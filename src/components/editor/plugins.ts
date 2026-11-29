"use client";

import {
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,
} from "@udecode/plate-basic-marks/react";
import { ParagraphPlugin } from "@udecode/plate/react";
import { HeadingPlugin } from "@udecode/plate-heading/react";
import { BlockquotePlugin } from "@udecode/plate-block-quote/react";
import { CodeBlockPlugin, CodeLinePlugin } from "@udecode/plate-code-block/react";
import { HorizontalRulePlugin } from "@udecode/plate-horizontal-rule/react";
import { LinkPlugin } from "@udecode/plate-link/react";
import {
  ListPlugin,
  BulletedListPlugin,
  NumberedListPlugin,
  ListItemPlugin,
  TodoListPlugin,
} from "@udecode/plate-list/react";
import { AutoformatPlugin } from "@udecode/plate-autoformat/react";
import { ImagePlugin } from "@udecode/plate-media/react";
import {
  TablePlugin,
  TableRowPlugin,
  TableCellPlugin,
  TableCellHeaderPlugin,
} from "@udecode/plate-table/react";
import { CalloutPlugin } from "@udecode/plate-callout/react";
import { TogglePlugin } from "@udecode/plate-toggle/react";
import { IndentPlugin } from "@udecode/plate-indent/react";
import { indent, outdent } from "@udecode/plate-indent";
import { Hotkeys } from "@udecode/plate";
import type { PlateEditor } from "@udecode/plate/react";
import { HEADING_KEYS } from "@udecode/plate-heading";
import { AudioPlugin } from "./audio-element";
import {
  TableElement,
  TableRowElement,
  TableCellElement,
  TableCellHeaderElement,
  CalloutElement,
  ToggleElement,
} from "./table-components";
import { uploadImageForEditor } from "@/lib/image-upload";
import { autoformatRules } from "./autoformat-rules";

// Notion-like features
import { NodeIdPlugin } from "@udecode/plate-node-id";
import { DndPlugin } from "@udecode/plate-dnd";
import { BlockSelectionPlugin } from "@udecode/plate-selection/react";
import { TrailingBlockPlugin } from "@udecode/plate-trailing-block";

// Custom element components
import {
  ParagraphElement,
  BlockquoteElement,
  CodeBlockElement,
  CodeLineElement,
  HrElement,
  UlElement,
  OlElement,
  LiElement,
  TodoListElement,
  ImageElement,
  LinkElement,
  BoldLeaf,
  ItalicLeaf,
  UnderlineLeaf,
  StrikethroughLeaf,
  CodeLeaf,
} from "./plate-components";

// Basic formatting plugins with custom leaf components
export const basicMarksPlugins = [
  BoldPlugin.configure({
    render: { node: BoldLeaf },
  }),
  ItalicPlugin.configure({
    render: { node: ItalicLeaf },
  }),
  UnderlinePlugin.configure({
    render: { node: UnderlineLeaf },
  }),
  StrikethroughPlugin.configure({
    render: { node: StrikethroughLeaf },
  }),
  CodePlugin.configure({
    render: { node: CodeLeaf },
  }),
];

// Block element plugins with custom element components
export const blockPlugins = [
  ParagraphPlugin.configure({
    render: { node: ParagraphElement },
  }),
  // HeadingPlugin uses Plate's default rendering with slate-h1/h2/h3 classes
  // We style these with CSS
  HeadingPlugin.configure({
    options: {
      levels: 3,
    },
  }),
  BlockquotePlugin.configure({
    render: { node: BlockquoteElement },
  }),
  CodeBlockPlugin.configure({
    render: { node: CodeBlockElement },
  }),
  CodeLinePlugin.configure({
    render: { node: CodeLineElement },
  }),
  HorizontalRulePlugin.configure({
    render: { node: HrElement },
  }),
  TablePlugin.configure({ render: { node: TableElement } }),
  TableRowPlugin.configure({ render: { node: TableRowElement } }),
  TableCellPlugin.configure({ render: { node: TableCellElement } }),
  TableCellHeaderPlugin.configure({ render: { node: TableCellHeaderElement } }),
  CalloutPlugin.configure({ render: { node: CalloutElement } }),
  TogglePlugin.configure({ render: { node: ToggleElement } }),
  AudioPlugin,
  // Pasted or dropped images are uploaded to R2 rather than stored inline.
  ImagePlugin.configure({
    options: { uploadImage: uploadImageForEditor },
    render: { node: ImageElement },
  }),
];

// List plugins with custom components
export const listPlugins = [
  ListPlugin,
  BulletedListPlugin.configure({
    render: { node: UlElement },
  }),
  NumberedListPlugin.configure({
    render: { node: OlElement },
  }),
  ListItemPlugin.configure({
    render: { node: LiElement },
  }),
  TodoListPlugin.configure({
    render: { node: TodoListElement },
  }),
];

/**
 * Block types that can be indented, which is what nests them inside a
 * toggle. Lists keep their own nesting (Tab inside a list item), tables use
 * Tab between cells and code blocks keep it for themselves, so those are
 * left out and the keys below do nothing there.
 */
const INDENTABLE: string[] = [
  ParagraphPlugin.key,
  HEADING_KEYS.h1,
  HEADING_KEYS.h2,
  HEADING_KEYS.h3,
  BlockquotePlugin.key,
  CalloutPlugin.key,
  TodoListPlugin.key,
  TogglePlugin.key,
];

/** The block under the cursor, when it is a top-level indentable one. */
function indentableBlock(editor: PlateEditor) {
  const entry = editor.api.block();
  if (!entry || entry[1].length !== 1) return undefined;
  return INDENTABLE.includes(entry[0].type as string) ? entry : undefined;
}

export const indentPlugins = [
  IndentPlugin.configure({
    inject: { targetPlugins: INDENTABLE },
    options: { offset: 24, unit: "px", indentMax: 6 },
    handlers: {
      onKeyDown: ({ editor, event }) => {
        if (event.defaultPrevented || !editor.selection) return;
        const isTab = Hotkeys.isTab(editor, event);
        const isUntab = Hotkeys.isUntab(editor, event);
        if (!isTab && !isUntab && event.key !== "Backspace" && event.key !== "Enter") return;
        // Every selected block must be a top-level indentable one, or Tab
        // would half apply (and Tab in a table cell or list stays theirs).
        const blocks = Array.from(editor.api.nodes({ block: true, mode: "highest" }));
        if (
          !blocks.length ||
          !blocks.every(([n, path]) => path.length === 1 && INDENTABLE.includes(n.type as string))
        ) {
          return;
        }

        if (isTab || isUntab) {
          event.preventDefault();
          if (isTab) indent(editor);
          else outdent(editor);
          return;
        }
        // Backspace at the very start, or Enter on an empty line, of an
        // indented block steps out one level first (leaving a toggle).
        const entry = indentableBlock(editor);
        if (!entry || !entry[0].indent || !editor.api.isCollapsed()) return;
        const atStart = editor.api.isAt({ start: true });
        const isEmpty = editor.api.isEmpty(entry[0]);
        if (
          (event.key === "Backspace" && atStart) ||
          (event.key === "Enter" && !event.shiftKey && isEmpty && entry[0].type === ParagraphPlugin.key)
        ) {
          event.preventDefault();
          outdent(editor);
        }
      },
    },
  }),
];

// Link plugin with custom component
export const linkPlugins = [
  LinkPlugin.configure({
    options: {
      defaultLinkAttributes: {
        target: "_blank",
        rel: "noopener noreferrer",
      },
    },
    render: { node: LinkElement },
  }),
];

// Notion-like behavior plugins
export const notionLikePlugins = [
  NodeIdPlugin, // Required for DnD and selection
  BlockSelectionPlugin,
  DndPlugin.configure({
    options: {
      enableScroller: true,
    },
  }),
  TrailingBlockPlugin.configure({
    options: {
      type: ParagraphPlugin.key,
    },
  }),
  // Markdown-style shortcuts while typing (rules in autoformat-rules.ts).
  AutoformatPlugin.configure({
    options: { enableUndoOnDelete: true, rules: autoformatRules },
  }),
];

// Combined plugins for the editor
export const editorPlugins = [
  ...notionLikePlugins,
  ...basicMarksPlugins,
  ...blockPlugins,
  ...listPlugins,
  ...indentPlugins,
  ...linkPlugins,
];
