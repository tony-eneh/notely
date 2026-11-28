import { describe, expect, it } from "vitest";
import { exportFileName, markdownToPlate, parseInline, plateToMarkdown } from "./markdown";

const doc = [
  { type: "h2", children: [{ text: "Plan" }] },
  {
    type: "p",
    children: [
      { text: "Some " },
      { text: "bold", bold: true },
      { text: " and " },
      { text: "code", code: true },
      { text: " plus a " },
      { type: "a", url: "https://example.com", children: [{ text: "link" }] },
      { text: "" },
    ],
  },
  {
    type: "ul",
    children: [
      { type: "li", children: [{ type: "lic", children: [{ text: "one" }] }] },
      { type: "li", children: [{ type: "lic", children: [{ text: "two" }] }] },
    ],
  },
  { type: "action_item", checked: true, children: [{ text: "done" }] },
  { type: "action_item", checked: false, children: [{ text: "todo" }] },
  { type: "blockquote", children: [{ text: "quoted" }] },
  { type: "code_block", children: [{ type: "code_line", children: [{ text: "const x = 1;" }] }] },
  { type: "hr", children: [{ text: "" }] },
];

describe("plateToMarkdown", () => {
  it("writes the title and each block type", () => {
    expect(plateToMarkdown(doc, "My note")).toBe(
      [
        "# My note",
        "## Plan",
        "Some **bold** and `code` plus a [link](https://example.com)",
        "- one\n- two",
        "- [x] done\n- [ ] todo",
        "> quoted",
        "```\nconst x = 1;\n```",
        "---",
      ].join("\n\n") + "\n"
    );
  });

  it("keeps spaces outside mark delimiters", () => {
    const md = plateToMarkdown([{ type: "p", children: [{ text: "a " }, { text: " b ", italic: true }] }]);
    expect(md).toBe("a  *b* \n");
  });
});

describe("markdownToPlate", () => {
  it("round-trips an exported note", () => {
    const md = plateToMarkdown(doc, "My note");
    const { title, content } = markdownToPlate(md);
    expect(title).toBe("My note");
    expect(plateToMarkdown(content, title)).toBe(md);
  });

  it("joins wrapped paragraph lines and splits on blank lines", () => {
    const { title, content } = markdownToPlate("first line\nsecond line\n\nnext");
    expect(title).toBeUndefined();
    expect(content.map((b) => b.type)).toEqual(["p", "p"]);
    expect(plateToMarkdown(content)).toBe("first line second line\n\nnext\n");
  });

  it("returns one empty paragraph for empty input", () => {
    expect(markdownToPlate("").content).toEqual([{ type: "p", children: [{ text: "" }] }]);
  });
});

describe("images", () => {
  it("round-trips an image block", () => {
    const doc = [{ type: "img", url: "/api/images/images/u1/a.png", alt: "chart", children: [{ text: "" }] }];
    const md = plateToMarkdown(doc);
    expect(md).toBe("![chart](/api/images/images/u1/a.png)\n");
    expect(markdownToPlate(md).content).toEqual(doc);
  });
});

describe("tables and callouts", () => {
  it("writes a GFM table with the first row as header", () => {
    const cell = (text: string) => ({ type: "td", children: [{ type: "p", children: [{ text }] }] });
    const table = {
      type: "table",
      children: [
        { type: "tr", children: [cell("Name"), cell("Qty")] },
        { type: "tr", children: [cell("Apples"), cell("3 | 4")] },
      ],
    };
    expect(plateToMarkdown([table])).toBe("| Name | Qty |\n| --- | --- |\n| Apples | 3 \\| 4 |\n");
  });

  it("writes a callout as a quote with its emoji", () => {
    expect(plateToMarkdown([{ type: "callout", icon: "!", children: [{ text: "Heads up" }] }])).toBe(
      "> ! Heads up\n"
    );
  });
});

describe("parseInline", () => {
  it("wraps inline links in text nodes", () => {
    const nodes = parseInline("[x](https://a)");
    expect(nodes[0]).toEqual({ text: "" });
    expect(nodes[nodes.length - 1]).toEqual({ text: "" });
  });
});

describe("exportFileName", () => {
  it("strips characters that are invalid in file names", () => {
    expect(exportFileName('a/b: "c"?')).toBe("a b c.md");
    expect(exportFileName("")).toBe("Untitled.md");
  });
});
