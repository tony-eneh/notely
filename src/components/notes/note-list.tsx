"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isOverlayOpen, isTypingTarget } from "@/lib/shortcuts";
import { clearQueuedSync, useOnline, useQueuedSync } from "@/hooks/use-online";
import { AnimatePresence, motion } from "motion/react";
import { TRANSITION, staggerDelay } from "@/lib/motion";
import { Feather, Plus } from "lucide-react";
import Link from "next/link";

import { Note } from "@/types";
import { NoteCard } from "./note-card";
import { BulkActionsBar } from "./bulk-actions-bar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface NoteListProps {
  notes: Note[];
  isLoading?: boolean;
  /** What the empty state should say when there is nothing to show. */
  emptyVariant?: "notes" | "search" | "favorites" | "archive" | "folder" | "tag" | "trash";
  emptyQuery?: string;
  /** Text search term to highlight on the cards (not for AI search). */
  highlight?: string;
  /** Where the empty state's "New Note" button goes (keeps the collection). */
  newNoteHref?: string;
  onFavorite?: (id: string, isFavorite: boolean) => void;
  onArchive?: (id: string) => void;
  onDelete?: (id: string) => void;
  onMove?: (id: string, folderId: string | null) => void;
  onDuplicate?: (id: string) => void;
  onPin?: (id: string, isPinned: boolean) => void;
  onRestore?: (id: string) => void;
  /** Cards in a grid, or one full-width row per note. */
  view?: "grid" | "list";
  /** Infinite scroll: more notes exist beyond these. */
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}

const EMPTY_STATES: Record<
  NonNullable<NoteListProps["emptyVariant"]>,
  { title: string; body: string; cta: boolean }
> = {
  notes: {
    title: "Begin Your Story",
    body: "Every great idea starts with a single note. Create your first one and let your thoughts flow.",
    cta: true,
  },
  search: {
    title: "No matches",
    body: "Nothing in your notes matches that search. Try a different word, or switch on AI Search for a meaning-based look.",
    cta: false,
  },
  favorites: {
    title: "No favorites yet",
    body: "Star a note from its menu and it will show up here for quick access.",
    cta: false,
  },
  archive: {
    title: "Archive is empty",
    body: "Notes you archive are kept here, out of the way but never deleted.",
    cta: false,
  },
  trash: {
    title: "The Trash is empty",
    body: "Deleted notes stay here for 30 days, so you can restore them, then they are removed for good.",
    cta: false,
  },
  tag: {
    title: "No notes with this tag",
    body: "Add the tag to a note from the tag field under its title.",
    cta: true,
  },
  folder: {
    title: "This collection is empty",
    body: "Notes filed into this collection will appear here.",
    cta: true,
  },
};

export function NoteList({
  notes,
  isLoading,
  emptyVariant = "notes",
  emptyQuery,
  highlight,
  newNoteHref = "/notes/new",
  onFavorite,
  onArchive,
  onDelete,
  onMove,
  onDuplicate,
  onPin,
  onRestore,
  view = "grid",
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: NoteListProps) {
  // Loads the next page when the end of the list scrolls into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || !onLoadMore) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && onLoadMore(),
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore]);

  const router = useRouter();
  // Keyboard selection (J/K); -1 until the user starts navigating.
  const [selected, setSelected] = useState(-1);
  const selectedIndex = Math.min(selected, notes.length - 1);
  const selectedNote = selectedIndex >= 0 ? notes[selectedIndex] : undefined;

  // Multi-select for bulk actions. Ids no longer in the list drop out.
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const checked = notes.filter((n) => checkedIds.has(n.id)).map((n) => n.id);
  const selectionMode = checked.length > 0;
  const rangeAnchor = useRef<number | null>(null);
  const toggleChecked = (index: number, extendRange: boolean) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      const id = notes[index].id;
      if (extendRange && rangeAnchor.current !== null) {
        // Shift-click selects everything between the last click and this one.
        const [from, to] = [rangeAnchor.current, index].sort((a, b) => a - b);
        for (let i = from; i <= to; i++) next.add(notes[i].id);
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    rangeAnchor.current = index;
  };
  const clearChecked = () => {
    setCheckedIds(new Set());
    rangeAnchor.current = null;
  };
  const bulkKind =
    emptyVariant === "archive" ? "archive" : emptyVariant === "trash" ? "trash" : "other";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target) || isOverlayOpen() || notes.length === 0) return;

      const move = (delta: number) => {
        e.preventDefault();
        const next = Math.max(0, Math.min(notes.length - 1, selectedIndex + delta));
        setSelected(next);
        document
          .querySelector(`[data-note-id="${notes[next].id}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };

      // A trashed note can only be opened, restored or deleted for good.
      const editable = Boolean(selectedNote && !selectedNote.deletedAt);

      if (e.key === "Escape" && checkedIds.size > 0) {
        e.preventDefault();
        setCheckedIds(new Set());
        return;
      }

      switch (e.key) {
        // Arrow keys are left alone so they keep scrolling the page.
        case "x":
          if (selectedNote) {
            e.preventDefault();
            const id = selectedNote.id;
            setCheckedIds((prev) => {
              const next = new Set(prev);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            });
          }
          break;
        case "j":
          move(1);
          break;
        case "k":
          move(-1);
          break;
        case "Enter":
        case "o":
          if (selectedNote) {
            e.preventDefault();
            router.push(`/notes/${selectedNote.id}`);
          }
          break;
        case "s":
          if (selectedNote && editable && onFavorite) {
            e.preventDefault();
            onFavorite(selectedNote.id, !selectedNote.isFavorite);
          }
          break;
        case "p":
          if (selectedNote && editable && onPin) {
            e.preventDefault();
            onPin(selectedNote.id, !selectedNote.isPinned);
          }
          break;
        case "e":
          if (selectedNote && editable && onArchive) {
            e.preventDefault();
            onArchive(selectedNote.id);
          }
          break;
        case "Delete":
        case "#":
          if (selectedNote && onDelete) {
            e.preventDefault();
            onDelete(selectedNote.id);
          }
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notes, selectedIndex, selectedNote, checkedIds, router, onFavorite, onArchive, onDelete, onPin]);

  const isOnline = useOnline();
  const queuedSync = useQueuedSync();

  // Once per session, have the service worker cache the most recent notes
  // so they open offline even if they haven't been opened yet.
  useEffect(() => {
    if (isLoading || !isOnline || notes.length === 0) return;
    if (sessionStorage.getItem("notely-prefetched")) return;
    const worker = navigator.serviceWorker?.controller;
    if (!worker) return;
    sessionStorage.setItem("notely-prefetched", "1");
    worker.postMessage({
      type: "notely-prefetch",
      urls: notes.filter((n) => !n.deletedAt).slice(0, 20).map((n) => `/notes/${n.id}`),
    });
  }, [isLoading, isOnline, notes]);

  // Back online: the service worker replays the outbox, so drop the badge.
  useEffect(() => {
    if (isOnline && queuedSync) clearQueuedSync();
  }, [isOnline, queuedSync]);

  if (isLoading) {
    return (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[...Array(6)].map((_, i) => (
          <div 
            key={i} 
            className="card-paper rounded-lg border border-border/50 p-5 space-y-3"
            style={{ animationDelay: `${i * 0.05}s` }}
          >
            <div className="flex items-center gap-2 mb-2">
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-10 w-full" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (notes.length === 0) {
    const emptyState = EMPTY_STATES[emptyVariant];

    return (
      <motion.div
        className="flex flex-col items-center justify-center py-20 text-center"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={TRANSITION.slow}
      >
        <div className="rounded-2xl bg-primary/5 p-6 mb-6 ring-1 ring-primary/10">
          <Feather className="h-10 w-10 text-primary" />
        </div>
        <h3 className="font-display text-2xl font-semibold mb-2 text-foreground">
          {emptyState.title}
        </h3>
        <p className="text-muted-foreground mb-6 max-w-sm leading-relaxed">
          {emptyVariant === "search" && emptyQuery
            ? `Nothing in your notes matches “${emptyQuery}”. Try a different word, or switch on AI Search for a meaning-based look.`
            : emptyState.body}
        </p>
        {emptyState.cta && (
          <Button asChild className="btn-shine gap-2 px-6">
            <Link href={newNoteHref}>
              <Plus className="h-4 w-4" />
              {emptyVariant === "folder" ? "New Note" : "Create Your First Note"}
            </Link>
          </Button>
        )}
      </motion.div>
    );
  }

  return (
    <div className="space-y-3">
      {(queuedSync || !isOnline) && (
        <div className="flex items-center gap-2 flex-wrap">
          {!isOnline && (
            <span className="text-xs text-amber-700 bg-amber-100 border border-amber-200 dark:text-amber-300 dark:bg-amber-950/50 dark:border-amber-900 rounded-full px-2 py-0.5">
              Offline, changes will sync later
            </span>
          )}
          {queuedSync && isOnline && (
            <span className="text-xs text-emerald-700 bg-emerald-100 border border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-900 rounded-full px-2 py-0.5">
              Syncing queued changes…
            </span>
          )}
        </div>
      )}

      <div
        className={
          view === "list" ? "grid gap-3" : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        }
      >
        <AnimatePresence mode="popLayout">
          {notes.map((note, index) => (
            <motion.div
              key={note.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, transition: TRANSITION.fast }}
              transition={{
                ...TRANSITION.base,
                // Stagger the first few cards only (capped), so a long list
                // never makes the reader wait.
                delay: staggerDelay(index),
              }}
            >
              <NoteCard
                note={note}
                selected={note.id === selectedNote?.id}
                highlight={highlight}
                onFavorite={onFavorite}
                onArchive={onArchive}
                onDelete={onDelete}
                onMove={onMove}
                onDuplicate={onDuplicate}
                onPin={onPin}
                onRestore={onRestore}
                compact={view === "list"}
                checked={checkedIds.has(note.id)}
                selectionMode={selectionMode}
                onToggleChecked={(shift) => toggleChecked(index, shift)}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {hasMore && (
        <div ref={sentinel} className="flex justify-center py-6">
          <Button variant="ghost" size="sm" onClick={onLoadMore} disabled={isLoadingMore}>
            {isLoadingMore ? "Loading..." : "Load more"}
          </Button>
        </div>
      )}

      <AnimatePresence>
        {selectionMode && (
          <BulkActionsBar ids={checked} kind={bulkKind} onClear={clearChecked} />
        )}
      </AnimatePresence>
    </div>
  );
}
