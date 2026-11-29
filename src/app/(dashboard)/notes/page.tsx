"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Star,
  Archive,
  FileText,
  Search,
  Sparkles,
  FolderClosed,
  Hash,
  LayoutGrid,
  List as ListIcon,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { motion } from "motion/react";

import { useNotes, type NoteSort } from "@/hooks/use-notes";
import { NoteList } from "@/components/notes";
import { Button } from "@/components/ui/button";
import { useFolders } from "@/components/folders/folders-context";
import { rememberListUrl } from "@/lib/last-list";

export default function NotesPage() {
  const searchParams = useSearchParams();
  const filter = searchParams.get("filter") || undefined;
  const query = searchParams.get("q") || undefined;
  const useAi = searchParams.get("ai") === "true";
  const folderId = searchParams.get("folderId") || undefined;
  const tag = searchParams.get("tag") || undefined;
  const isTrash = filter === "trash";

  // Sort and layout are per-browser preferences, read after mount so the
  // server render and hydration agree.
  const [sort, setSort] = useState<NoteSort>("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  useEffect(() => {
    const storedSort = localStorage.getItem("notely-sort");
    const storedView = localStorage.getItem("notely-view");
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of stored preferences */
    if (storedSort === "created" || storedSort === "title") setSort(storedSort);
    if (storedView === "list") setView("list");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  const changeSort = (next: NoteSort) => {
    setSort(next);
    localStorage.setItem("notely-sort", next);
  };
  const changeView = (next: "grid" | "list") => {
    setView(next);
    localStorage.setItem("notely-view", next);
  };

  const {
    notes,
    isLoading,
    error,
    aiResponse,
    toggleFavorite,
    archiveNote,
    deleteNote,
    moveNote,
    duplicateNote,
    togglePin,
    restoreNote,
    emptyTrash,
    hasMore,
    isLoadingMore,
    loadMore,
    total,
  } = useNotes({ filter, query, useAi, folderId, tag, sort });
  const { byId: foldersById } = useFolders();

  const listUrl = `/notes${searchParams.size ? `?${searchParams}` : ""}`;
  useEffect(() => {
    rememberListUrl(listUrl);
  }, [listUrl]);

  const getTitle = () => {
    if (query) return `Search Results`;
    if (folderId) return foldersById.get(folderId)?.name || "Collection";
    if (filter === "favorites") return "Favorites";
    if (filter === "archive") return "Archive";
    if (filter === "trash") return "Trash";
    if (tag) return `#${tag}`;
    return "All Notes";
  };

  // An element, not a component picked during render (which the React
  // Compiler rejects because it would remount on every render).
  const iconClass = "h-5 w-5 text-primary";
  const icon = query ? (
    <Search className={iconClass} />
  ) : folderId ? (
    <FolderClosed className={iconClass} />
  ) : filter === "favorites" ? (
    <Star className={iconClass} />
  ) : filter === "archive" ? (
    <Archive className={iconClass} />
  ) : filter === "trash" ? (
    <Trash2 className={iconClass} />
  ) : tag ? (
    <Hash className={iconClass} />
  ) : (
    <FileText className={iconClass} />
  );
  // A new note started from a collection or tag view lands in it.
  const newNoteParams = new URLSearchParams();
  if (folderId) newNoteParams.set("folderId", folderId);
  if (tag) newNoteParams.set("tag", tag);
  const newNoteHref = `/notes/new${newNoteParams.size ? `?${newNoteParams}` : ""}`;

  return (
    <div className="px-6 md:px-10 lg:px-16 py-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <motion.div 
        className="flex items-start justify-between mb-10"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              {icon}
            </div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
              {getTitle()}
            </h1>
          </div>
          {query ? (
            <p className="text-muted-foreground ml-[52px]">
              {isLoading
                ? `Searching for “${query}”…`
                : `${notes.length} ${notes.length === 1 ? "result" : "results"} for “${query}”${
                    folderId
                      ? ` in ${foldersById.get(folderId)?.name ?? "this collection"}`
                      : filter === "favorites"
                        ? " in Favorites"
                        : filter === "archive"
                          ? " in the Archive"
                          : ""
                  }`}
            </p>
          ) : (
            <p className="text-muted-foreground ml-[52px]">
              {isLoading
                ? "Loading your notes..."
                : isTrash
                  ? `${total} ${total === 1 ? "note" : "notes"}, deleted for good after 30 days`
                  : `${total} ${total === 1 ? "note" : "notes"} in your collection`}
            </p>
          )}
        </div>
        {isTrash ? (
          <Button
            variant="outline"
            className="gap-2 text-destructive hover:text-destructive"
            disabled={notes.length === 0}
            onClick={() => {
              if (window.confirm(`Delete all ${notes.length} notes in the Trash for good? This can't be undone.`)) {
                void emptyTrash();
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
            Empty Trash
          </Button>
        ) : (
          <Button asChild className="btn-shine gap-2 shadow-md shadow-primary/20">
            <Link href={newNoteHref}>
              <Plus className="h-4 w-4" />
              New Note
            </Link>
          </Button>
        )}
      </motion.div>

      {error && (
        <div className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* AI summary of semantic search results */}
      {aiResponse && (
        <div className="mb-6 flex gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="text-sm text-foreground/80">{aiResponse}</p>
        </div>
      )}

      {/* Sort and layout (AI search is ordered by relevance instead) */}
      {!useAi && (
        <div className="mb-4 flex items-center justify-end gap-2 text-sm">
          <label className="flex items-center gap-2 text-muted-foreground">
            <span className="sr-only sm:not-sr-only">Sort by</span>
            <select
              value={sort}
              onChange={(e) => changeSort(e.target.value as NoteSort)}
              className="rounded-md border border-border/60 bg-background px-2 py-1 text-sm text-foreground"
            >
              <option value="updated">Last edited</option>
              <option value="created">Date created</option>
              <option value="title">Title</option>
            </select>
          </label>
          <div className="inline-flex rounded-md border border-border/60 p-0.5">
            <button
              type="button"
              onClick={() => changeView("grid")}
              aria-pressed={view === "grid"}
              aria-label="Grid view"
              className={`rounded p-1 ${view === "grid" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => changeView("list")}
              aria-pressed={view === "list"}
              aria-label="List view"
              className={`rounded p-1 ${view === "list" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
            >
              <ListIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Notes Grid */}
      <NoteList
        view={view}
        notes={notes}
        isLoading={isLoading}
        emptyVariant={
          query
            ? "search"
            : folderId
              ? "folder"
              : filter === "favorites"
                ? "favorites"
                : filter === "archive"
                  ? "archive"
                  : isTrash
                    ? "trash"
                    : tag
                    ? "tag"
                    : "notes"
        }
        emptyQuery={query}
        highlight={useAi ? undefined : query}
        newNoteHref={newNoteHref}
        onFavorite={toggleFavorite}
        onArchive={archiveNote}
        onMove={moveNote}
        onDuplicate={duplicateNote}
        onPin={togglePin}
        onRestore={restoreNote}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        onLoadMore={loadMore}
        onDelete={
          isTrash
            ? (id: string) => {
                const title = notes.find((n) => n.id === id)?.title || "Untitled";
                if (window.confirm(`Delete \u201c${title}\u201d for good? This can't be undone.`)) {
                  void deleteNote(id);
                }
              }
            : deleteNote
        }
      />
    </div>
  );
}
