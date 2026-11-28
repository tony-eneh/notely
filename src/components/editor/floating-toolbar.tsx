"use client";

import { useEffect, useRef, useState } from "react";
import { useEditorRef } from "@udecode/plate/react";
import {
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,
} from "@udecode/plate-basic-marks/react";
import { Bold, Code, Italic, Loader2, Sparkles, Strikethrough, Underline } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { aiAssist } from "@/lib/ai-assist";

const REWRITES = [
  { id: "improve", label: "Improve" },
  { id: "shorten", label: "Shorten" },
  { id: "expand", label: "Expand" },
  { id: "grammar", label: "Fix grammar" },
  { id: "friendly", label: "Friendlier" },
  { id: "formal", label: "More formal" },
] as const;

const MARKS = [
  { key: BoldPlugin.key, icon: Bold, label: "Bold" },
  { key: ItalicPlugin.key, icon: Italic, label: "Italic" },
  { key: UnderlinePlugin.key, icon: Underline, label: "Underline" },
  { key: StrikethroughPlugin.key, icon: Strikethrough, label: "Strikethrough" },
] as const;

/** Formatting and AI rewrite for the text selected in the editor. */
export function FloatingToolbar() {
  const editor = useEditorRef();
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [aiOpen, setAiOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // While a rewrite is running the DOM selection may move; keep the toolbar
  // and remember which range to replace.
  const busyRef = useRef(false);

  useEffect(() => {
    const handleSelectionChange = () => {
      if (busyRef.current) return;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.toString().trim()) {
        setShow(false);
        setAiOpen(false);
        return;
      }

      // Only selections inside the editor: selecting the title or a tag
      // used to show the toolbar and then format the editor instead.
      const anchor = selection.anchorNode;
      const anchorEl = anchor instanceof Element ? anchor : anchor?.parentElement;
      if (!anchorEl?.closest(".notion-editor")) {
        setShow(false);
        return;
      }

      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        setShow(false);
        return;
      }

      // The toolbar is position: fixed, so viewport coordinates as they are
      // (adding scrollY pushed it off the selection on a scrolled page).
      setPosition({
        top: Math.max(8, rect.top - 50),
        left: rect.left + rect.width / 2,
      });
      setShow(true);
    };

    document.addEventListener("selectionchange", handleSelectionChange);
    return () => document.removeEventListener("selectionchange", handleSelectionChange);
  }, []);

  const toggleMark = (markType: string) => {
    if (editor.marks?.[markType]) editor.tf.removeMark(markType);
    else editor.tf.addMark(markType, true);
  };

  const rewrite = async (instruction: string, language?: string) => {
    const range = editor.selection;
    if (!range) return;
    const text = editor.api.string(range);
    if (!text.trim()) return;

    busyRef.current = true;
    setBusy(language ? "translate" : instruction);
    try {
      const { text: result } = await aiAssist<{ text: string }>("rewrite", {
        text,
        instruction,
        language,
      });
      if (!result) throw new Error("The AI returned nothing.");
      // One undoable step: select the original range again and type over it.
      editor.tf.select(range);
      editor.tf.insertText(result);
      setAiOpen(false);
    } catch (error) {
      toast.error("Couldn't rewrite the selection", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const translate = () => {
    const language = window.prompt("Translate into which language?", "English");
    if (language?.trim()) void rewrite("translate", language.trim());
  };

  if (!show) return null;

  return (
    <div
      className={cn(
        "fixed z-50 flex flex-col items-center gap-1 rounded-lg border bg-popover p-1 shadow-lg",
        "animate-in fade-in-0 zoom-in-95"
      )}
      style={{ top: `${position.top}px`, left: `${position.left}px`, transform: "translateX(-50%)" }}
      // Keep the editor's selection: buttons act on mouse down.
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-1">
        {MARKS.map(({ key, icon: Icon, label }) => (
          <Button
            key={key}
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 hover:bg-accent"
            aria-label={label}
            title={label}
            onMouseDown={(e) => {
              e.preventDefault();
              toggleMark(key);
            }}
          >
            <Icon className="h-4 w-4" />
          </Button>
        ))}
        <Separator orientation="vertical" className="mx-1 h-5" />
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 hover:bg-accent"
          aria-label="Code"
          title="Code"
          onMouseDown={(e) => {
            e.preventDefault();
            toggleMark(CodePlugin.key);
          }}
        >
          <Code className="h-4 w-4" />
        </Button>
        <Separator orientation="vertical" className="mx-1 h-5" />
        <Button
          variant="ghost"
          size="sm"
          className={cn("h-7 gap-1 px-2 text-indigo-600 dark:text-indigo-400", aiOpen && "bg-accent")}
          aria-expanded={aiOpen}
          onMouseDown={(e) => {
            e.preventDefault();
            setAiOpen((open) => !open);
          }}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          AI
        </Button>
      </div>

      {aiOpen && (
        <div className="flex max-w-[22rem] flex-wrap justify-center gap-1 border-t pt-1">
          {REWRITES.map(({ id, label }) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={busy !== null}
              onMouseDown={(e) => {
                e.preventDefault();
                void rewrite(id);
              }}
            >
              {busy === id && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
              {label}
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            disabled={busy !== null}
            onMouseDown={(e) => {
              e.preventDefault();
              translate();
            }}
          >
            {busy === "translate" && <Loader2 className="mr-1 h-3 w-3 animate-spin" />}
            Translate...
          </Button>
        </div>
      )}
    </div>
  );
}
