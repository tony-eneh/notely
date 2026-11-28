"use client";

import { useEffect } from "react";
import type { Value } from "@udecode/plate";
import { Plate, PlateContent, usePlateEditor } from "@udecode/plate/react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { cn } from "@/lib/utils";
import { editorPlugins } from "./plugins";
import { FloatingToolbar } from "./floating-toolbar";
import { SlashCommandMenu } from "./slash-command-menu";
import { NoteLinkMenu } from "./note-link-menu";
import { MobileToolbar } from "./mobile-toolbar";

/** Imperative access for content inserted from outside (AI, voice). */
export interface PlateEditorHandle {
  /**
   * Inserts blocks after the block holding the cursor (or at the end when
   * the editor has never been focused). Goes through the editor, so it is
   * undoable and the cursor stays put.
   */
  insertBlocks: (blocks: unknown[], where?: "cursor" | "end") => void;
}

export interface PlateEditorProps {
  /** Filled with a PlateEditorHandle once the editor exists. */
  handleRef?: React.MutableRefObject<PlateEditorHandle | null>;
  initialValue?: unknown[];
  onChange?: (value: unknown[]) => void;
  onSave?: () => void;
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
}

const defaultInitialValue = [
  {
    type: "p",
    children: [{ text: "" }],
  },
];

export function PlateEditor({
  handleRef,
  initialValue,
  onChange,
  onSave,
  placeholder = "Type '/' for commands, or just start writing...",
  className,
  readOnly = false,
}: PlateEditorProps) {
  const editor = usePlateEditor({
    plugins: editorPlugins,
    // Stored notes are Plate JSON; the app keeps them as unknown[].
    value: (initialValue as Value | undefined) || defaultInitialValue,
  });

  useEffect(() => {
    if (!handleRef) return;
    handleRef.current = {
      insertBlocks: (blocks, where = "cursor") => {
        if (!blocks.length) return;
        const top = editor.selection?.anchor.path[0];
        const at =
          where === "cursor" && typeof top === "number"
            ? top + 1
            : editor.children.length;
        editor.tf.insertNodes(
          blocks as Parameters<typeof editor.tf.insertNodes>[0],
          { at: [at] }
        );
      },
    };
    return () => {
      handleRef.current = null;
    };
  }, [editor, handleRef]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Save on Ctrl/Cmd + S
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        onSave?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onSave]);

  return (
    <DndProvider backend={HTML5Backend}>
      <div className={cn("flex flex-col gap-4 w-full", className)} id="plate-editor-container">
        <Plate
          editor={editor}
          onChange={({ value }) => onChange?.(value)}
        >
          {!readOnly && (
            <>
              <FloatingToolbar />
              <SlashCommandMenu />
              <NoteLinkMenu />
              <MobileToolbar />
            </>
          )}
          
          <PlateContent
            className={cn(
              "notion-editor",
              "min-h-[calc(100vh-20rem)] w-full",
              "focus:outline-none",
              "text-[16px] leading-[1.6]",
              readOnly && "min-h-0"
            )}
            placeholder={placeholder}
            readOnly={readOnly}
          />
        </Plate>
      </div>
    </DndProvider>
  );
}
