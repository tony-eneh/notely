"use client";

import { useEffect, useState } from "react";
import { useEditorRef } from "@udecode/plate/react";
import { BoldPlugin, ItalicPlugin } from "@udecode/plate-basic-marks/react";
import { toggleList } from "@udecode/plate-list";
import { BulletedListPlugin, TodoListPlugin } from "@udecode/plate-list/react";
import {
  Bold,
  ChevronDown,
  Heading2,
  Italic,
  List,
  ListChecks,
  Redo2,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Formatting buttons pinned just above the on-screen keyboard while the
 * editor has focus, on touch devices only (desktop has the floating
 * toolbar and shortcuts). visualViewport tells us where the keyboard is.
 */
export function MobileToolbar() {
  const editor = useEditorRef();
  const [focused, setFocused] = useState(false);
  const [bottom, setBottom] = useState(0);
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(pointer: coarse)");
    const update = () => setCoarse(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!coarse) return;
    const onFocusChange = () => {
      const active = document.activeElement;
      setFocused(Boolean(active?.closest?.(".notion-editor")));
    };
    const viewport = window.visualViewport;
    const onViewport = () => {
      if (!viewport) return;
      // Space taken at the bottom by the keyboard (0 when it's closed).
      setBottom(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    };
    document.addEventListener("focusin", onFocusChange);
    document.addEventListener("focusout", onFocusChange);
    viewport?.addEventListener("resize", onViewport);
    viewport?.addEventListener("scroll", onViewport);
    onViewport();
    return () => {
      document.removeEventListener("focusin", onFocusChange);
      document.removeEventListener("focusout", onFocusChange);
      viewport?.removeEventListener("resize", onViewport);
      viewport?.removeEventListener("scroll", onViewport);
    };
  }, [coarse]);

  if (!coarse || !focused) return null;

  const toggleMark = (key: string) => {
    if (editor.marks?.[key]) editor.tf.removeMark(key);
    else editor.tf.addMark(key, true);
  };
  const toggleBlock = (type: string) => {
    const block = editor.api.block();
    editor.tf.setNodes({ type: block && block[0].type === type ? "p" : type });
  };

  const buttons: { label: string; icon: React.ReactNode; run: () => void; active?: boolean }[] = [
    { label: "Bold", icon: <Bold className="h-5 w-5" />, run: () => toggleMark(BoldPlugin.key), active: Boolean(editor.marks?.[BoldPlugin.key]) },
    { label: "Italic", icon: <Italic className="h-5 w-5" />, run: () => toggleMark(ItalicPlugin.key), active: Boolean(editor.marks?.[ItalicPlugin.key]) },
    { label: "Heading", icon: <Heading2 className="h-5 w-5" />, run: () => toggleBlock("h2") },
    { label: "Bulleted list", icon: <List className="h-5 w-5" />, run: () => toggleList(editor, { type: BulletedListPlugin.key }) },
    { label: "Checklist", icon: <ListChecks className="h-5 w-5" />, run: () => toggleBlock(TodoListPlugin.key) },
    { label: "Undo", icon: <Undo2 className="h-5 w-5" />, run: () => editor.undo() },
    { label: "Redo", icon: <Redo2 className="h-5 w-5" />, run: () => editor.redo() },
  ];

  return (
    <div
      className="fixed inset-x-0 z-50 flex items-center justify-between gap-1 border-t bg-background/95 px-2 py-1.5 backdrop-blur"
      style={{ bottom }}
      role="toolbar"
      aria-label="Formatting"
    >
      <div className="flex items-center gap-0.5 overflow-x-auto">
        {buttons.map(({ label, icon, run, active }) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            // Mouse/touch down without stealing focus keeps the keyboard up.
            onPointerDown={(e) => {
              e.preventDefault();
              run();
            }}
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground active:bg-accent",
              active && "bg-accent text-foreground"
            )}
          >
            {icon}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label="Hide keyboard"
        onPointerDown={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground active:bg-accent"
      >
        <ChevronDown className="h-5 w-5" />
      </button>
    </div>
  );
}
