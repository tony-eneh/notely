import { describe, expect, it } from "vitest";
import { createPlateEditor } from "@udecode/plate/react";
import { TogglePlugin, buildToggleIndex } from "@udecode/plate-toggle/react";
import { editorPlugins } from "./plugins";

// Headless checks of how the editor's toggle and indent plugins fit
// together: the parts that decide where typed lines end up.

function editorWith(value: unknown[]) {
  const editor = createPlateEditor({ plugins: editorPlugins, value: value as never });
  return editor;
}

function endOf(editor: ReturnType<typeof editorWith>, index: number) {
  editor.tf.select(editor.api.end([index]));
}

describe("toggle blocks in the editor", () => {
  it("Enter on an open toggle starts an indented line inside it", () => {
    const editor = editorWith([{ type: "toggle", id: "t1", children: [{ text: "Question" }] }]);
    editor.getApi(TogglePlugin).toggle.toggleIds(["t1"], true);
    endOf(editor, 0);
    editor.tf.insertBreak();

    const [, second] = editor.children as { type: string; indent?: number; id?: string }[];
    expect(second.type).toBe("p");
    expect(second.indent).toBe(1);
    expect(buildToggleIndex(editor.children as never).get(second.id)).toEqual(["t1"]);
  });

  it("Enter on a closed toggle adds a new toggle after its hidden content", () => {
    const editor = editorWith([
      { type: "toggle", id: "t1", children: [{ text: "Question" }] },
      { type: "p", id: "a", indent: 1, children: [{ text: "hidden answer" }] },
    ]);
    endOf(editor, 0);
    editor.tf.insertBreak();

    const types = (editor.children as { type: string; id?: string }[]).map((n) => n.id ?? n.type);
    expect(types[0]).toBe("t1");
    expect(types[1]).toBe("a");
    expect((editor.children[2] as { type: string }).type).toBe("toggle");
  });

  it("keeps indents only on block types that support them", () => {
    const editor = editorWith([
      { type: "p", id: "p", indent: 2, children: [{ text: "para" }] },
      { type: "code_block", id: "c", indent: 1, children: [{ type: "code_line", children: [{ text: "x" }] }] },
    ]);
    editor.tf.normalize({ force: true });
    const [para, code] = editor.children as { indent?: number }[];
    expect(para.indent).toBe(2);
    expect(code.indent).toBeUndefined();
  });

  it("gives existing blocks ids, which toggles need to track what is hidden", () => {
    const editor = editorWith([
      { type: "p", children: [{ text: "old note, saved before ids" }] },
      { type: "toggle", children: [{ text: "T" }] },
    ]);
    for (const node of editor.children as { id?: string }[]) {
      expect(typeof node.id).toBe("string");
    }
  });
});

describe("indent keys", () => {
  function press(editor: ReturnType<typeof editorWith>, key: string, shiftKey = false) {
    const codes: Record<string, number> = { Tab: 9, Enter: 13, Backspace: 8 };
    const event = {
      key,
      keyCode: codes[key],
      which: codes[key],
      shiftKey,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    const plugin = editor.getPlugin({ key: "indent" });
    (plugin.handlers.onKeyDown as (ctx: unknown) => void)({ ...editor.getEditorPlugin?.(plugin), editor, event, plugin });
    return event.defaultPrevented;
  }
  const indentAt = (editor: ReturnType<typeof editorWith>, i: number) =>
    (editor.children[i] as { indent?: number }).indent;

  it("Tab and Shift+Tab indent and outdent a paragraph", () => {
    const editor = editorWith([{ type: "p", id: "a", children: [{ text: "x" }] }]);
    endOf(editor, 0);
    expect(press(editor, "Tab")).toBe(true);
    expect(indentAt(editor, 0)).toBe(1);
    press(editor, "Tab", true);
    expect(indentAt(editor, 0)).toBeUndefined();
  });

  it("leaves Tab to lists and tables", () => {
    const list = editorWith([
      { type: "ul", children: [{ type: "li", children: [{ type: "lic", children: [{ text: "item" }] }] }] },
    ]);
    list.tf.select(list.api.end([0]));
    expect(press(list, "Tab")).toBe(false);

    const table = editorWith([
      {
        type: "table",
        children: [{ type: "tr", children: [{ type: "td", children: [{ type: "p", children: [{ text: "cell" }] }] }] }],
      },
    ]);
    table.tf.select(table.api.end([0]));
    expect(press(table, "Tab")).toBe(false);
  });

  it("Enter on an empty indented line and Backspace at its start step out", () => {
    const editor = editorWith([
      { type: "p", id: "e", indent: 2, children: [{ text: "" }] },
      { type: "p", id: "f", indent: 1, children: [{ text: "text" }] },
    ]);
    endOf(editor, 0);
    expect(press(editor, "Enter")).toBe(true);
    expect(indentAt(editor, 0)).toBe(1);

    editor.tf.select(editor.api.start([1]));
    expect(press(editor, "Backspace")).toBe(true);
    expect(indentAt(editor, 1)).toBeUndefined();

    // Mid-text Backspace and Enter on a non-empty line are untouched.
    editor.tf.select(editor.api.end([1]));
    expect(press(editor, "Backspace")).toBe(false);
  });
});
