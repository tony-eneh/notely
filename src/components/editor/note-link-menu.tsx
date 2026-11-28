"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useEditorRef } from "@udecode/plate/react";
import { FileText, Loader2 } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface NoteHit {
  id: string;
  title: string;
}

/**
 * Typing "[[" opens a picker of your notes; choosing one replaces
 * "[[query" with a link to that note (url /notes/<id>), which is what the
 * backlinks on the other note look for.
 */
export function NoteLinkMenu() {
  const editor = useEditorRef();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<NoteHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(0);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setHits([]);
  }, []);

  // Looks at the text before the cursor for an unfinished "[[".
  const check = useCallback(() => {
    const selection = window.getSelection();
    const node = selection?.anchorNode;
    if (!selection || !node || !selection.isCollapsed) return close();
    const element = node instanceof Element ? node : node.parentElement;
    if (!element?.closest(".notion-editor")) return close();

    const before = (node.textContent ?? "").slice(0, selection.anchorOffset);
    const at = before.lastIndexOf("[[");
    const typed = at === -1 ? null : before.slice(at + 2);
    if (typed === null || typed.includes("]") || typed.length > 60) return close();

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    // position: fixed, so viewport coordinates as they are.
    setPosition({ top: rect.bottom + 4, left: rect.left });
    setQuery(typed);
    setOpen(true);
  }, [close]);

  // Titles matching what was typed (recent notes when nothing yet).
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ limit: "8" });
        if (query.trim()) params.set("q", query.trim());
        const response = await fetch(`/api/notes?${params}`, { signal: controller.signal });
        if (response.ok) {
          const notes: NoteHit[] = await response.json();
          setHits(notes.slice(0, 8).map(({ id, title }) => ({ id, title })));
          setSelected(0);
        }
      } catch {
        // aborted
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const choose = useCallback(
    (note: NoteHit) => {
      if (!editor.selection) return;
      for (let i = 0; i < query.length + 2; i++) editor.tf.deleteBackward("character");
      // The trailing text node leaves the cursor after the link, not in it.
      editor.tf.insertNodes([
        { type: "a", url: `/notes/${note.id}`, children: [{ text: note.title || "Untitled" }] },
        { text: " " },
      ] as Parameters<typeof editor.tf.insertNodes>[0]);
      close();
    },
    [editor, query, close]
  );

  useEffect(() => {
    const onKeyUp = (e: KeyboardEvent) => {
      if (open && ["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key)) return;
      setTimeout(check, 10);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowDown" && hits.length) {
        e.preventDefault();
        e.stopPropagation();
        setSelected((s) => (s + 1) % hits.length);
      } else if (e.key === "ArrowUp" && hits.length) {
        e.preventDefault();
        e.stopPropagation();
        setSelected((s) => (s - 1 + hits.length) % hits.length);
      } else if ((e.key === "Enter" || e.key === "Tab") && hits[selected]) {
        e.preventDefault();
        e.stopPropagation();
        choose(hits[selected]);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keyup", onKeyUp);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open, hits, selected, check, choose, close]);

  if (!open) return null;

  return (
    <Card
      ref={menuRef}
      className="fixed z-50 w-[300px] max-h-80 overflow-y-auto p-1.5 shadow-lg border bg-popover animate-in fade-in-0 zoom-in-95"
      style={{ top: `${position.top}px`, left: `${position.left}px` }}
    >
      <div className="flex items-center justify-between px-2 py-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        Link to a note
        {loading && <Loader2 className="h-3 w-3 animate-spin" />}
      </div>
      {!loading && hits.length === 0 && (
        <div className="px-2 py-2 text-sm text-muted-foreground">No notes match &ldquo;{query}&rdquo;</div>
      )}
      {hits.map((note, i) => (
        <button
          key={note.id}
          type="button"
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent",
            i === selected && "bg-accent"
          )}
          onMouseDown={(e) => {
            e.preventDefault();
            choose(note);
          }}
          onMouseEnter={() => setSelected(i)}
        >
          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{note.title || "Untitled"}</span>
        </button>
      ))}
    </Card>
  );
}
