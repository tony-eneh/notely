"use client";

import { useEffect, useState } from "react";
import { formatDistanceToNow, format } from "date-fns";
import { History, Loader2, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { NoteRenderer } from "./note-renderer";

interface VersionSummary {
  id: string;
  title: string;
  createdAt: string;
  preview: string;
  words: number;
}

interface VersionFull {
  id: string;
  title: string;
  content: unknown;
  createdAt: string;
}

interface VersionHistoryDialogProps {
  noteId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Puts this version back as the note's content. */
  onRestore: (version: { title: string; content: unknown[] }) => Promise<void>;
}

/** Lists a note's saved versions with a preview, and restores one. */
export function VersionHistoryDialog({ noteId, open, onOpenChange, onRestore }: VersionHistoryDialogProps) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [selected, setSelected] = useState<VersionFull | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!open || !noteId) return;
    let cancelled = false;
    fetch(`/api/notes/${noteId}/versions`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: VersionSummary[]) => {
        if (!cancelled) setVersions(list);
      })
      .catch(() => !cancelled && setVersions([]));
    return () => {
      cancelled = true;
    };
  }, [open, noteId]);

  const select = async (id: string) => {
    if (!noteId) return;
    setLoadingId(id);
    try {
      const response = await fetch(`/api/notes/${noteId}/versions?version=${encodeURIComponent(id)}`);
      if (response.ok) setSelected(await response.json());
    } finally {
      setLoadingId(null);
    }
  };

  const restore = async () => {
    if (!selected) return;
    setRestoring(true);
    try {
      await onRestore({
        title: selected.title,
        content: Array.isArray(selected.content) ? selected.content : [],
      });
      onOpenChange(false);
    } finally {
      setRestoring(false);
    }
  };

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setSelected(null);
      setVersions(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-[860px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4" /> Version history
          </DialogTitle>
          <DialogDescription>
            A version is kept before each stretch of editing (at most one every 10 minutes,
            the latest 50). Restoring keeps the current text as a version too.
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-[320px] gap-4 sm:grid-cols-[240px_1fr]">
          <ul className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
            {versions === null && (
              <li className="flex items-center gap-2 p-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading
              </li>
            )}
            {versions?.length === 0 && (
              <li className="p-2 text-sm text-muted-foreground">
                No earlier versions yet. They appear once the note has been edited for a while.
              </li>
            )}
            {versions?.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => select(v.id)}
                  className={cn(
                    "w-full rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent",
                    selected?.id === v.id && "bg-accent"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium" title={format(new Date(v.createdAt), "PPpp")}>
                      {formatDistanceToNow(new Date(v.createdAt), { addSuffix: true })}
                    </span>
                    {loadingId === v.id && <Loader2 className="h-3 w-3 animate-spin" />}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {v.title || "Untitled"} · {v.words} words
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="flex min-w-0 flex-col rounded-lg border border-border/60">
            {selected ? (
              <>
                <div className="max-h-[52vh] flex-1 overflow-y-auto p-4">
                  <h2 className="mb-3 font-display text-2xl font-semibold">{selected.title || "Untitled"}</h2>
                  <NoteRenderer content={selected.content} />
                </div>
                <div className="flex items-center justify-between gap-2 border-t p-3">
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(selected.createdAt), "PPpp")}
                  </span>
                  <Button size="sm" className="gap-2" onClick={restore} disabled={restoring}>
                    {restoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                    Restore this version
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
                Pick a version to preview it.
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
