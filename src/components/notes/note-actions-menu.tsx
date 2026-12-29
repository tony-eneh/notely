"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, Copy, FileDown, History, Loader2, MoreHorizontal, Printer, Star, Trash2 } from "lucide-react";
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
import { track } from "@/lib/analytics";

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
  /** Downloads the note as Markdown (done by the editor, which has the content). */
  onExport?: () => void;
  /** Opens the version history. */
  onShowHistory?: () => void;
  /** Opens the print view, to save as PDF. */
  onPrint?: () => void;
  /** In the Trash: delete means delete forever, after confirmation. */
  isTrashed?: boolean;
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
  isTrashed = false,
  onExport,
  onShowHistory,
  onPrint,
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
      track("note_created", { source: "duplicate" });
      toast(`Created “${copy.title}”`);
      onDuplicated?.(copy.id);
    } catch {
      toast.error("Couldn't duplicate the note");
    }
  };

  // Outside the Trash this only moves the note there, so it needs no
  // confirmation: the toast's Undo restores it.
  const deleteNote = async () => {
    if (!noteId) return;
    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/notes/${noteId}${isTrashed ? "?permanent=1" : ""}`,
        { method: "DELETE" }
      );
      if (!response.ok) throw new Error();
      setConfirmOpen(false);
      const id = noteId;
      if (isTrashed) {
        toast(`Deleted “${title || "Untitled"}” forever`);
      } else {
        toast(`Moved “${title || "Untitled"}” to the Trash`, {
          action: {
            label: "Undo",
            onClick: () => {
              fetch(`/api/notes/${id}/restore`, { method: "POST" })
                .then((r) => {
                  if (!r.ok) throw new Error();
                  toast("Note restored");
                })
                .catch(() => toast.error("Couldn't restore the note"));
            },
          },
        });
      }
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
          {onExport && (
            <DropdownMenuItem onClick={onExport} className="gap-2">
              <FileDown className="h-4 w-4" />
              Export as Markdown
            </DropdownMenuItem>
          )}
          {onPrint && (
            <DropdownMenuItem onClick={onPrint} className="gap-2">
              <Printer className="h-4 w-4" />
              Export as PDF
            </DropdownMenuItem>
          )}
          {onShowHistory && (
            <DropdownMenuItem onClick={onShowHistory} className="gap-2">
              <History className="h-4 w-4" />
              Version history
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => (isTrashed ? setConfirmOpen(true) : void deleteNote())}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            {isTrashed ? "Delete forever" : "Move to Trash"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmOpen && Boolean(noteId)} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete this note forever?</DialogTitle>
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
