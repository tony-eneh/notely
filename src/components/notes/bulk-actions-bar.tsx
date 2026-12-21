"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useIsPresent } from "motion/react";
import {
  Archive,
  ArchiveRestore,
  FolderInput,
  Hash,
  Loader2,
  RotateCcw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoveToMenuItems } from "@/components/folders/move-to-menu";
import { NOTES_CHANGED_EVENT } from "@/components/folders/folders-context";
import { TRANSITION } from "@/lib/motion";

type BulkAction =
  | "archive"
  | "unarchive"
  | "favorite"
  | "trash"
  | "restore"
  | { action: "move"; folderId: string | null }
  | { action: "tag"; tag: string };

interface BulkActionsBarProps {
  ids: string[];
  /** Which list this is, to offer archive vs unarchive and trash vs restore. */
  kind: "archive" | "trash" | "other";
  onClear: () => void;
}

const PAST_TENSE: Record<string, string> = {
  archive: "Archived",
  unarchive: "Unarchived",
  favorite: "Starred",
  trash: "Moved to the Trash:",
  restore: "Restored",
  move: "Moved",
  tag: "Tagged",
};

/** Floating bar for acting on the notes selected in the list. */
export function BulkActionsBar({ ids, kind, onClear }: BulkActionsBarProps) {
  const router = useRouter();
  const isPresent = useIsPresent();
  const [busy, setBusy] = useState(false);

  const run = async (op: BulkAction) => {
    const payload = typeof op === "string" ? { action: op } : op;
    setBusy(true);
    try {
      const response = await fetch("/api/notes/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, ...payload }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error);
      const n = data.count ?? ids.length;
      toast(`${PAST_TENSE[payload.action]} ${n} ${n === 1 ? "note" : "notes"}`);
      onClear();
      window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "Couldn't update the notes");
    } finally {
      setBusy(false);
    }
  };

  const addTag = () => {
    const tag = window.prompt(`Add a tag to ${ids.length} ${ids.length === 1 ? "note" : "notes"}:`);
    if (tag?.trim()) void run({ action: "tag", tag: tag.trim() });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={TRANSITION.base}
      // A leaving bar must not catch the next tap.
      style={{ pointerEvents: isPresent ? undefined : "none" }}
      className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-wrap items-center gap-1 rounded-xl border bg-popover px-2 py-1.5 shadow-xl"
      role="toolbar"
      aria-label="Actions for selected notes"
    >
      <span className="px-2 text-sm font-medium">
        {ids.length} selected
      </span>
      {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}

      {kind === "trash" ? (
        <Button size="sm" variant="ghost" className="gap-1.5" disabled={busy} onClick={() => run("restore")}>
          <RotateCcw className="h-4 w-4" /> Restore
        </Button>
      ) : (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" className="gap-1.5" disabled={busy}>
                <FolderInput className="h-4 w-4" /> Move
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" className="w-52 max-h-80 overflow-y-auto">
              <MoveToMenuItems
                currentFolderId={undefined}
                onMove={(folderId) => run({ action: "move", folderId })}
              />
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" variant="ghost" className="gap-1.5" disabled={busy} onClick={addTag}>
            <Hash className="h-4 w-4" /> Tag
          </Button>
          <Button size="sm" variant="ghost" className="gap-1.5" disabled={busy} onClick={() => run("favorite")}>
            <Star className="h-4 w-4" /> Star
          </Button>
          {kind === "archive" ? (
            <Button size="sm" variant="ghost" className="gap-1.5" disabled={busy} onClick={() => run("unarchive")}>
              <ArchiveRestore className="h-4 w-4" /> Unarchive
            </Button>
          ) : (
            <Button size="sm" variant="ghost" className="gap-1.5" disabled={busy} onClick={() => run("archive")}>
              <Archive className="h-4 w-4" /> Archive
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="gap-1.5 text-destructive hover:text-destructive"
            disabled={busy}
            onClick={() => run("trash")}
          >
            <Trash2 className="h-4 w-4" /> Trash
          </Button>
        </>
      )}

      <Button
        size="icon"
        variant="ghost"
        className="h-8 w-8"
        onClick={onClear}
        aria-label="Clear selection (Esc)"
        title="Clear selection (Esc)"
      >
        <X className="h-4 w-4" />
      </Button>
    </motion.div>
  );
}
