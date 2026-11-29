"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { extractPlainText } from "@/lib/content";
import { newNoteId } from "@/lib/ids";

export interface NoteDraft {
  title: string;
  content: unknown[];
  folderId: string | null;
  audioUrl: string;
  audioSize?: number;
  audioDuration?: number;
  transcriptionStatus: string;
  /** Sent only when the note is created; later tag edits PATCH on their own. */
  tags?: string[];
}

export type SaveStatus =
  /** Nothing saved yet this session. */
  | "idle"
  | "saving"
  | "saved"
  /** The service worker parked the write; it replays when back online. */
  | "queued"
  /** The request never reached the server. Retried when back online. */
  | "offline"
  /** The server refused or failed the write. */
  | "error";

const AUTOSAVE_DELAY_MS = 1000;
// fetch() rejects keepalive bodies over 64KB, so larger notes rely on the
// beforeunload prompt instead when the page is closing.
const KEEPALIVE_LIMIT = 60_000;

function hasSubstance(draft: NoteDraft): boolean {
  return Boolean(
    draft.title.trim() || extractPlainText(draft.content) || draft.audioUrl
  );
}

interface UseNoteAutosaveOptions {
  initialNoteId?: string;
  draft: NoteDraft;
  /** Called once when an unsaved note gets its server id. */
  onCreated?: (id: string) => void;
}

/**
 * Saves a note shortly after each change, and makes sure the last change is
 * not lost when the user navigates away.
 *
 * Every change bumps a revision counter; a save records the revision it sent
 * and only marks the note clean if nothing changed while it was in flight.
 * Saves run one at a time, so a manual save and an autosave never race.
 */
export function useNoteAutosave({ initialNoteId, draft, onCreated }: UseNoteAutosaveOptions) {
  const [noteId, setNoteId] = useState(initialNoteId);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [isDirty, setIsDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const draftRef = useRef(draft);
  const noteIdRef = useRef(initialNoteId);
  const onCreatedRef = useRef(onCreated);
  // The id a new note will be created with, made up front so a create
  // queued offline and the edits after it agree on it.
  const pendingId = useRef<string | null>(null);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    draftRef.current = draft;
    onCreatedRef.current = onCreated;
  });

  const dirty = () => revision.current !== savedRevision.current;

  const persistOnce = useCallback(async (keepalive: boolean): Promise<boolean> => {
    const sentRevision = revision.current;
    const current = draftRef.current;
    const id = noteIdRef.current;

    // Opening /notes/new and leaving without typing should not leave an
    // empty "Untitled" note behind.
    if (!id && !hasSubstance(current)) {
      savedRevision.current = sentRevision;
      setIsDirty(false);
      return true;
    }

    // Tags are replaced wholesale on PATCH, so leave them out of routine
    // saves (the editor PATCHes them itself when they change).
    const { tags, ...rest } = current;
    if (!id) pendingId.current ??= newNoteId();
    const body = JSON.stringify({
      ...rest,
      ...(id ? {} : { tags, id: pendingId.current }),
      title: current.title || "Untitled",
      audioUrl: current.audioUrl || null,
    });

    setStatus("saving");
    let response: Response;
    try {
      response = await fetch(id ? `/api/notes/${id}` : "/api/notes", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: keepalive && body.length < KEEPALIVE_LIMIT,
      });
    } catch {
      setStatus("offline");
      return false;
    }

    if (!response.ok) {
      setStatus("error");
      return false;
    }

    if (!id) {
      const created = await response.json().catch(() => null);
      if (!created?.id) {
        setStatus("error");
        return false;
      }
      noteIdRef.current = created.id;
      setNoteId(created.id);
      onCreatedRef.current?.(created.id);
    }

    savedRevision.current = Math.max(savedRevision.current, sentRevision);
    setIsDirty(dirty());
    setStatus(response.status === 202 ? "queued" : "saved");
    setLastSavedAt(new Date());
    return true;
  }, []);

  /** Saves now if anything is unsaved. Resolves true once the note is clean. */
  const saveNow = useCallback(
    async (options: { keepalive?: boolean } = {}): Promise<boolean> => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      while (inFlight.current) await inFlight.current;
      if (!dirty()) return true;

      const pending = persistOnce(Boolean(options.keepalive));
      inFlight.current = pending;
      try {
        return await pending;
      } finally {
        inFlight.current = null;
      }
    },
    [persistOnce]
  );

  /** Records a change and schedules a save. */
  const markDirty = useCallback(() => {
    revision.current += 1;
    setIsDirty(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void saveNow();
    }, AUTOSAVE_DELAY_MS);
  }, [saveNow]);

  /** Forgets unsaved changes, e.g. once the note has been deleted. */
  const discard = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    savedRevision.current = revision.current;
    setIsDirty(false);
  }, []);

  // Flush instead of dropping the pending save when the user leaves: client
  // navigation unmounts us, closing the tab fires pagehide, and switching away
  // on mobile often kills the page without either.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden" && dirty()) {
        void saveNow({ keepalive: true });
      }
    };
    const onPageHide = () => {
      if (dirty()) void saveNow({ keepalive: true });
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty()) return;
      event.preventDefault();
      // Older browsers need returnValue set to show the prompt.
      event.returnValue = "";
    };
    const onOnline = () => {
      if (dirty()) void saveNow();
    };

    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("online", onOnline);

    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("online", onOnline);
      if (dirty()) void saveNow({ keepalive: true });
    };
  }, [saveNow]);

  return { noteId, status, isDirty, lastSavedAt, markDirty, saveNow, discard };
}
