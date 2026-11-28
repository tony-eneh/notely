"use client";

import { useEffect } from "react";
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
} from "lucide-react";
import Link from "next/link";
import { motion } from "motion/react";

import { useNotes } from "@/hooks/use-notes";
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
  } = useNotes({ filter, query, useAi, folderId, tag });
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
                : `${notes.length} ${notes.length === 1 ? "note" : "notes"} in your collection`}
            </p>
          )}
        </div>
        <Button asChild className="btn-shine gap-2 shadow-md shadow-primary/20">
          <Link href={newNoteHref}>
            <Plus className="h-4 w-4" />
            New Note
          </Link>
        </Button>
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

      {/* Notes Grid */}
      <NoteList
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
                  : tag
                    ? "tag"
                    : "notes"
        }
        emptyQuery={query}
        highlight={useAi ? undefined : query}
        newNoteHref={newNoteHref}
        onFavorite={toggleFavorite}
        onArchive={archiveNote}
        onDelete={deleteNote}
        onMove={moveNote}
        onDuplicate={duplicateNote}
        onPin={togglePin}
      />
    </div>
  );
}
