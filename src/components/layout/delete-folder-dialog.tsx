"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useFolders, NOTES_CHANGED_EVENT } from "@/components/folders/folders-context";

interface DeleteFolderDialogProps {
  folder: { id: string; name: string; noteCount: number; hasChildren: boolean } | null;
  onOpenChange: (open: boolean) => void;
}

/** Deletes a collection after asking where its notes should go. */
export function DeleteFolderDialog({ folder, onOpenChange }: DeleteFolderDialogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { flat } = useFolders();
  const [moveTo, setMoveTo] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const destinations = flat.filter((f) => f.id !== folder?.id);

  const handleDelete = async () => {
    if (!folder) return;
    setIsDeleting(true);
    try {
      const query = moveTo ? `?moveNotesTo=${encodeURIComponent(moveTo)}` : "";
      const response = await fetch(`/api/folders/${folder.id}${query}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to delete collection");
      }

      onOpenChange(false);
      setMoveTo("");
      // Viewing the deleted collection: fall back to All Notes.
      if (pathname === "/notes" && searchParams.get("folderId") === folder.id) {
        router.push("/notes");
      }
      router.refresh();
      window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
      toast({ title: `Deleted “${folder.name}”` });
    } catch (error) {
      toast({
        title: "Couldn't delete the collection",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={Boolean(folder)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{folder?.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            The collection is removed; no notes are deleted.
            {folder?.hasChildren && " Its sub-collections become top-level collections."}
          </DialogDescription>
        </DialogHeader>

        {folder && folder.noteCount > 0 && (
          <label className="block space-y-2 text-sm">
            <span>
              Move its {folder.noteCount} {folder.noteCount === 1 ? "note" : "notes"} to
            </span>
            <select
              value={moveTo}
              onChange={(e) => setMoveTo(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">No collection (All Notes)</option>
              {destinations.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.depth > 0 ? "   " : ""}
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isDeleting}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
            {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete collection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
