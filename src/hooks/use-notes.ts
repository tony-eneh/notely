"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Note } from "@/types";
import { NOTES_CHANGED_EVENT } from "@/components/folders/folders-context";
import { track } from "@/lib/analytics";

const UNDO_WINDOW_MS = 5000;
// Notes per page in the list; more load as you scroll.
const PAGE_SIZE = 60;

export type NoteSort = "updated" | "created" | "title";

/** The server's order (pinned first, then the sort), for re-sorting locally. */
function compareNotes(sort: NoteSort) {
  return (a: Note, b: Note) =>
    Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) ||
    (sort === "title"
      ? (a.title || "").localeCompare(b.title || "")
      : new Date(sort === "created" ? b.createdAt : b.updatedAt).getTime() -
        new Date(sort === "created" ? a.createdAt : a.updatedAt).getTime());
}

export interface NotesQuery {
  filter?: string;
  query?: string;
  useAi?: boolean;
  folderId?: string;
  tag?: string;
  sort?: NoteSort;
}

export function useNotes(options: NotesQuery = {}) {
  const { filter, query, useAi = false, folderId, tag, sort = "updated" } = options;
  const router = useRouter();

  const [notes, setNotes] = useState<Note[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Guards against out-of-order responses when the query changes fast.
  const requestIdRef = useRef(0);

  const fetchNotes = useCallback(async (params: NotesQuery = {}) => {
    const requestId = ++requestIdRef.current;
    const isCurrent = () => requestId === requestIdRef.current;

    setIsLoading(true);
    setError(null);
    setAiResponse(null);

    try {
      // Semantic search goes through the AI endpoint; everything else is a
      // plain filtered/text query against /api/notes.
      if (params.query && params.useAi) {
        const response = await fetch("/api/ai/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: params.query,
            useAi: true,
            folderId: params.folderId,
            filter: params.filter,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || "Failed to search notes");
        }

        if (!isCurrent()) return;
        setNotes(data.notes ?? []);
        setNextCursor(null);
        setAiResponse(data.aiResponse || null);
        return;
      }

      const search = new URLSearchParams({ limit: String(PAGE_SIZE) });
      if (params.filter) search.set("filter", params.filter);
      if (params.query) search.set("q", params.query);
      if (params.folderId) search.set("folderId", params.folderId);
      if (params.tag) search.set("tag", params.tag);
      if (params.sort && params.sort !== "updated") search.set("sort", params.sort);

      const response = await fetch(`/api/notes?${search}`);
      if (!response.ok) throw new Error("Failed to fetch notes");

      const data = await response.json();
      if (!isCurrent()) return;
      setNotes(data);
      setNextCursor(response.headers.get("X-Next-Cursor"));
      const totalHeader = response.headers.get("X-Total-Count");
      setTotal(totalHeader ? Number(totalHeader) : null);
    } catch (err) {
      if (!isCurrent()) return;
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  }, []);

  // Depends on primitives, not the options object, so a fresh literal from the
  // caller does not retrigger the fetch on every render.
  useEffect(() => {
    fetchNotes({ filter, query, useAi, folderId, tag, sort });
  }, [filter, query, useAi, folderId, tag, sort, fetchNotes]);

  // Something outside this hook (a drop on the sidebar) changed notes.
  useEffect(() => {
    const refetch = () => fetchNotes({ filter, query, useAi, folderId, tag, sort });
    window.addEventListener(NOTES_CHANGED_EVENT, refetch);
    return () => window.removeEventListener(NOTES_CHANGED_EVENT, refetch);
  }, [filter, query, useAi, folderId, tag, sort, fetchNotes]);

  /** Appends the next page of the current list. */
  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore) return;
    const requestId = requestIdRef.current;
    setIsLoadingMore(true);
    try {
      const search = new URLSearchParams({ limit: String(PAGE_SIZE), cursor: nextCursor });
      if (filter) search.set("filter", filter);
      if (query) search.set("q", query);
      if (folderId) search.set("folderId", folderId);
      if (tag) search.set("tag", tag);
      if (sort !== "updated") search.set("sort", sort);
      const response = await fetch(`/api/notes?${search}`);
      if (!response.ok) throw new Error();
      const page: Note[] = await response.json();
      // The list was reloaded meanwhile: this page belongs to the old one.
      if (requestId !== requestIdRef.current) return;
      setNotes((prev) => [...prev, ...page.filter((n) => !prev.some((p) => p.id === n.id))]);
      setNextCursor(response.headers.get("X-Next-Cursor"));
    } catch {
      toast.error("Couldn't load more notes");
    } finally {
      setIsLoadingMore(false);
    }
  }, [nextCursor, isLoadingMore, filter, query, folderId, tag, sort]);

  const createNote = async (data: Partial<Note>) => {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) throw new Error("Failed to create note");
    const newNote = await response.json();
    setNotes((prev) => [newNote, ...prev]);
    router.refresh();
    return newNote;
  };

  const updateNote = async (id: string, data: Partial<Note>) => {
    const response = await fetch(`/api/notes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });

    if (!response.ok) throw new Error("Failed to update note");
    const updatedNote = await response.json();
    setNotes((prev) =>
      prev.map((note) => (note.id === id ? updatedNote : note))
    );
    return updatedNote;
  };

  // Delete moves a note to the Trash at once, with Undo (restore). In the
  // Trash itself it means "delete forever", which the UI confirms first.
  const deleteNote = async (id: string) => {
    const index = notes.findIndex((n) => n.id === id);
    const note = notes[index];
    if (!note) return;
    const permanent = filter === "trash";

    const restoreInList = () =>
      setNotes((prev) => {
        if (prev.some((n) => n.id === id)) return prev;
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, note);
        return next;
      });

    setNotes((prev) => prev.filter((n) => n.id !== id));
    try {
      const response = await fetch(`/api/notes/${id}${permanent ? "?permanent=1" : ""}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      restoreInList();
      toast.error("Couldn't delete the note", { description: "Please try again." });
      return;
    }

    if (permanent) {
      toast(`Deleted “${note.title || "Untitled"}” forever`);
      return;
    }
    toast(`Moved “${note.title || "Untitled"}” to the Trash`, {
      duration: UNDO_WINDOW_MS,
      action: {
        label: "Undo",
        onClick: async () => {
          restoreInList();
          const undo = await fetch(`/api/notes/${id}/restore`, { method: "POST" }).catch(
            () => null
          );
          if (!undo?.ok) {
            setNotes((prev) => prev.filter((n) => n.id !== id));
            toast.error("Couldn't restore the note");
          }
          router.refresh();
        },
      },
    });
  };

  /** Takes a note out of the Trash (used by the Trash view). */
  const restoreNote = async (id: string) => {
    const note = notes.find((n) => n.id === id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
    try {
      const response = await fetch(`/api/notes/${id}/restore`, { method: "POST" });
      if (!response.ok) throw new Error();
      router.refresh();
      toast(`Restored “${note?.title || "Untitled"}”`, {
        action: { label: "Open", onClick: () => router.push(`/notes/${id}`) },
      });
    } catch {
      if (note) setNotes((prev) => [note, ...prev]);
      toast.error("Couldn't restore the note");
    }
  };

  /** Deletes everything in the Trash for good. */
  const emptyTrash = async () => {
    const previous = notes;
    setNotes([]);
    try {
      const response = await fetch("/api/notes/trash", { method: "DELETE" });
      if (!response.ok) throw new Error();
      toast("Trash emptied");
    } catch {
      setNotes(previous);
      toast.error("Couldn't empty the Trash");
    }
  };

  // Favorite, archive and move update the list first and roll back if the
  // server refuses, so the UI responds at once and a failure is visible
  // (these used to wait on the request and fail as unhandled rejections).
  const snapshotRestore = (id: string) => {
    const index = notes.findIndex((n) => n.id === id);
    const note = notes[index];
    return () =>
      setNotes((prev) => {
        const without = prev.filter((n) => n.id !== id);
        if (!note) return prev;
        without.splice(Math.min(index, without.length), 0, note);
        return without;
      });
  };

  const toggleFavorite = async (id: string, isFavorite: boolean) => {
    const restore = snapshotRestore(id);
    setNotes((prev) =>
      prev
        .map((n) => (n.id === id ? { ...n, isFavorite } : n))
        // Unstarring inside Favorites removes it from this list.
        .filter((n) => filter !== "favorites" || n.isFavorite)
    );
    try {
      await updateNote(id, { isFavorite });
      if (filter === "favorites" && !isFavorite) {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }
    } catch {
      restore();
      toast.error("Couldn't update favorites");
    }
  };

  const togglePin = async (id: string, isPinned: boolean) => {
    const restore = snapshotRestore(id);
    // Re-sort locally in the server's order.
    const sortPinned = (list: Note[]) => [...list].sort(compareNotes(sort));
    setNotes((prev) => sortPinned(prev.map((n) => (n.id === id ? { ...n, isPinned } : n))));
    try {
      await updateNote(id, { isPinned });
      setNotes((prev) => sortPinned(prev));
    } catch {
      restore();
      toast.error(isPinned ? "Couldn't pin the note" : "Couldn't unpin the note");
    }
  };

  const archiveNote = async (id: string) => {
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    const restore = snapshotRestore(id);
    const archiving = !note.isArchived;

    // The archive view lists archived notes and every other view lists
    // unarchived ones, so a toggled note no longer belongs in the current list.
    setNotes((prev) => prev.filter((n) => n.id !== id));
    try {
      const response = await fetch(`/api/notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isArchived: archiving }),
      });
      if (!response.ok) throw new Error();
      router.refresh();
      toast(archiving ? "Note archived" : "Note restored", {
        action: {
          label: "Undo",
          onClick: async () => {
            restore();
            const undo = await fetch(`/api/notes/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ isArchived: !archiving }),
            }).catch(() => null);
            if (!undo?.ok) {
              setNotes((prev) => prev.filter((n) => n.id !== id));
              toast.error("Couldn't undo");
            }
            router.refresh();
          },
        },
      });
    } catch {
      restore();
      toast.error("Couldn't update the archive");
    }
  };

  const moveNote = async (id: string, targetFolderId: string | null) => {
    const restore = snapshotRestore(id);
    // Inside a collection view, a note moved elsewhere no longer belongs here.
    if (folderId && targetFolderId !== folderId) {
      setNotes((prev) => prev.filter((n) => n.id !== id));
    }
    try {
      await updateNote(id, { folderId: targetFolderId });
      if (folderId && targetFolderId !== folderId) {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }
      // Sidebar counts are rendered on the server.
      router.refresh();
    } catch {
      restore();
      toast.error("Couldn't move the note");
    }
  };

  const duplicateNote = async (id: string) => {
    try {
      const response = await fetch(`/api/notes/${id}/duplicate`, { method: "POST" });
      if (!response.ok) throw new Error();
      const copy: Note = await response.json();
      track("note_created", { source: "duplicate" });
      // Newest first, which is where the list's updatedAt order puts it.
      setNotes((prev) => [copy, ...prev]);
      router.refresh();
      toast(`Created “${copy.title}”`, {
        action: { label: "Open", onClick: () => router.push(`/notes/${copy.id}`) },
      });
    } catch {
      toast.error("Couldn't duplicate the note");
    }
  };

  return {
    notes,
    isLoading,
    error,
    aiResponse,
    fetchNotes,
    createNote,
    updateNote,
    deleteNote,
    toggleFavorite,
    archiveNote,
    moveNote,
    duplicateNote,
    togglePin,
    restoreNote,
    emptyTrash,
    hasMore: nextCursor !== null,
    /** All matching notes, loaded or not (falls back to the loaded count). */
    total: total ?? notes.length,
    isLoadingMore,
    loadMore,
  };
}
