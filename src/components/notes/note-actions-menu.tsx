"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Copy, Loader2, MoreHorizontal, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface NoteActionsMenuProps {
  /** Undefined until a new note has been saved once. */
  noteId?: string;
  title: string;
  isFavorite: boolean;
  isArchived: boolean;
  onFavoriteChange: (isFavorite: boolean) => void;
  onArchiveChange: (isArchived: boolean) => void;
  /** Called after the note is gone; the editor navigates away. */
  onDeleted: () => void;
  /** Runs before copying, so the copy includes unsaved edits. */
  beforeDuplicate?: () => Promise<unknown>;
  /** Called with the copy's id; the editor opens it. */
  onDuplicated?: (id: string) => void;
  /** Lets keyboard shortcuts open the delete confirmation. */
  confirmDeleteOpen?: boolean;
  onConfirmDeleteOpenChange?: (open: boolean) => void;
}

async function patchNote(id: string, data: Record<string, unknown>) {
  const response = await fetch(`/api/notes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Request failed");
}

/** Favorite, archive and delete for the note open in the editor. */
export function NoteActionsMenu({
  noteId,
  title,
  isFavorite,
  isArchived,
  onFavoriteChange,
  onArchiveChange,
  onDeleted,
  onDuplicated,
  beforeDuplicate,
  confirmDeleteOpen,
  onConfirmDeleteOpenChange,
}: NoteActionsMenuProps) {
  const [localConfirmOpen, setLocalConfirmOpen] = useState(false);
  const confirmOpen = confirmDeleteOpen ?? localConfirmOpen;
  const setConfirmOpen = onConfirmDeleteOpenChange ?? setLocalConfirmOpen;
  const [isDeleting, setIsDeleting] = useState(false);

  const toggleFavorite = async () => {
    if (!noteId) return;
    const next = !isFavorite;
    onFavoriteChange(next);
    try {
      await patchNote(noteId, { isFavorite: next });
    } catch {
      onFavoriteChange(!next);
      toast.error("Couldn't update favorites");
    }
  };

  const toggleArchive = async () => {
    if (!noteId) return;
    const next = !isArchived;
    onArchiveChange(next);
    try {
      await patchNote(noteId, { isArchived: next });
      toast(next ? "Note archived" : "Note restored from archive", {
        action: {
          label: "Undo",
          onClick: () => {
            onArchiveChange(!next);
            patchNote(noteId, { isArchived: !next }).catch(() => {
              onArchiveChange(next);
              toast.error("Couldn't undo");
            });
          },
        },
      });
    } catch {
      onArchiveChange(!next);
      toast.error("Couldn't update the archive");
    }
  };

  const duplicate = async () => {
    if (!noteId) return;
    try {
      await beforeDuplicate?.();
      const response = await fetch(`/api/notes/${noteId}/duplicate`, { method: "POST" });
      if (!response.ok) throw new Error();
      const copy = await response.json();
      toast(`Created “${copy.title}”`);
      onDuplicated?.(copy.id);
    } catch {
      toast.error("Couldn't duplicate the note");
    }
  };

  const deleteNote = async () => {
    if (!noteId) return;
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setConfirmOpen(false);
      toast(`Deleted “${title || "Untitled"}”`);
      onDeleted();
    } catch {
      toast.error("Couldn't delete the note", { description: "Please try again." });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            aria-label="Note actions"
            disabled={!noteId}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={toggleFavorite} className="gap-2">
            <Star className={cn("h-4 w-4", isFavorite && "fill-primary text-primary")} />
            {isFavorite ? "Remove from favorites" : "Add to favorites"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={toggleArchive} className="gap-2">
            {isArchived ? (
              <ArchiveRestore className="h-4 w-4" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            {isArchived ? "Unarchive" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={duplicate} className="gap-2">
            <Copy className="h-4 w-4" />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setConfirmOpen(true)}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmOpen && Boolean(noteId)} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete this note?</DialogTitle>
            <DialogDescription>
              &ldquo;{title || "Untitled"}&rdquo; will be deleted permanently.
              This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={isDeleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={deleteNote} disabled={isDeleting}>
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
