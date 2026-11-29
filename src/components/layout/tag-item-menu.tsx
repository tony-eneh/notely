"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { FOLDER_COLORS } from "@/lib/folder-colors";
import { cn } from "@/lib/utils";
import { NOTES_CHANGED_EVENT, type TagSummary } from "@/components/folders/folders-context";

/** The "..." menu beside a tag in the sidebar: edit or delete it. */
export function TagItemMenu({ tag }: { tag: TagSummary }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState(tag.color);
  const [busy, setBusy] = useState(false);

  const viewingTag = pathname === "/notes" && searchParams.get("tag") === tag.name;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`/api/tags/${tag.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // Tags start with a colour outside the palette, so only send it if
        // it was changed.
        body: JSON.stringify({ name, ...(color !== tag.color ? { color } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error);
      setEditing(false);
      if (viewingTag && name.trim() !== tag.name) {
        router.replace(`/notes?tag=${encodeURIComponent(name.trim().replace(/^#/, ""))}`);
      }
      router.refresh();
      window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Couldn't update the tag");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete the tag #${tag.name}? It is removed from ${tag.count} ${tag.count === 1 ? "note" : "notes"}; the notes stay.`)) {
      return;
    }
    try {
      const response = await fetch(`/api/tags/${tag.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      if (viewingTag) router.push("/notes");
      router.refresh();
      window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
      toast(`Deleted #${tag.name}`);
    } catch {
      toast.error("Couldn't delete the tag");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Actions for tag ${tag.name}`}
            className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-sidebar-foreground/50 opacity-0 transition-opacity hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:opacity-100 group-hover/tag:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="right" className="w-44">
          <DropdownMenuItem
            className="gap-2"
            onClick={() => {
              setName(tag.name);
              setColor(tag.color);
              setEditing(true);
            }}
          >
            <Pencil className="h-4 w-4" /> Rename or recolour
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={remove} className="gap-2 text-destructive focus:text-destructive">
            <Trash2 className="h-4 w-4" /> Delete tag
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Edit tag</DialogTitle>
            <DialogDescription>Renaming updates every note with this tag.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus />
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
              {FOLDER_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-background",
                    color === c ? "ring-2 ring-foreground/60" : "hover:ring-2 hover:ring-border"
                  )}
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                </button>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={!name.trim() || busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
