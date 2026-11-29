"use client";

import type { AutoformatBlockRule, AutoformatRule } from "@udecode/plate-autoformat";
import { ParagraphPlugin } from "@udecode/plate/react";
import {
  BoldPlugin,
  CodePlugin,
  ItalicPlugin,
  StrikethroughPlugin,
} from "@udecode/plate-basic-marks/react";
import { BlockquotePlugin } from "@udecode/plate-block-quote/react";
import { insertEmptyCodeBlock } from "@udecode/plate-code-block";
import { CodeBlockPlugin } from "@udecode/plate-code-block/react";
import { HorizontalRulePlugin } from "@udecode/plate-horizontal-rule/react";
import { toggleList, unwrapList } from "@udecode/plate-list";
import {
  BulletedListPlugin,
  ListItemPlugin,
  NumberedListPlugin,
  TodoListPlugin,
} from "@udecode/plate-list/react";

type Editor = Parameters<NonNullable<AutoformatBlockRule["format"]>>[0];

// Typing these at the start of a line turns the line into that block, the
// way Markdown does: "# " heading, "- " bullet, "[] " checklist and so on.

// Changing block type inside a code block would mangle code, so skip it there.
const notInCodeBlock = (editor: Editor) => {
  const block = editor.api.block();
  return !block || block[0].type !== CodeBlockPlugin.key;
};

const preFormat: AutoformatBlockRule["preFormat"] = (editor) => unwrapList(editor);

const listRule = (match: string[], type: string): AutoformatBlockRule => ({
  mode: "block",
  match,
  type: ListItemPlugin.key,
  preFormat,
  format: (editor) => {
    if (notInCodeBlock(editor)) toggleList(editor, { type });
  },
});

export const autoformatRules: AutoformatRule[] = [
  { mode: "block", match: "# ", type: "h1", preFormat },
  { mode: "block", match: "## ", type: "h2", preFormat },
  { mode: "block", match: "### ", type: "h3", preFormat },
  { mode: "block", match: "> ", type: BlockquotePlugin.key, preFormat },
  listRule(["* ", "- "], BulletedListPlugin.key),
  listRule(["1. ", "1) "], NumberedListPlugin.key),
  { mode: "block", match: "[] ", type: TodoListPlugin.key, preFormat },
  {
    mode: "block",
    match: "[x] ",
    type: TodoListPlugin.key,
    preFormat,
    format: (editor) =>
      editor.tf.setNodes(
        { type: TodoListPlugin.key, checked: true },
        { match: (n) => editor.api.isBlock(n) }
      ),
  },
  {
    mode: "block",
    match: "```",
    type: CodeBlockPlugin.key,
    triggerAtBlockStart: false,
    preFormat,
    format: (editor) =>
      insertEmptyCodeBlock(editor, {
        defaultType: ParagraphPlugin.key,
        insertNodesOptions: { select: true },
      }),
  },
  {
    mode: "block",
    match: ["---", "___"],
    type: HorizontalRulePlugin.key,
    format: (editor) => {
      editor.tf.setNodes({ type: HorizontalRulePlugin.key });
      editor.tf.insertNodes({ type: ParagraphPlugin.key, children: [{ text: "" }] });
    },
  },
  // Inline marks: **bold**, *italic* / _italic_, ~~strike~~, `code`.
  { mode: "mark", match: "**", type: BoldPlugin.key },
  { mode: "mark", match: "*", type: ItalicPlugin.key },
  { mode: "mark", match: "_", type: ItalicPlugin.key },
  { mode: "mark", match: "~~", type: StrikethroughPlugin.key },
  { mode: "mark", match: "`", type: CodePlugin.key },
];
