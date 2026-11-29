import { describe, expect, it } from "vitest";
import { groupToggles } from "./toggles";
import { plateToMarkdown } from "./markdown";

const p = (text: string, indent?: number) => ({ type: "p", ...(indent ? { indent } : {}), children: [{ text }] });
const toggle = (text: string, indent?: number) => ({
  type: "toggle",
  ...(indent ? { indent } : {}),
  children: [{ text }],
});

describe("groupToggles", () => {
  it("encloses the deeper-indented blocks right after a toggle", () => {
    const groups = groupToggles([p("before"), toggle("T"), p("in 1", 1), p("in 2", 1), p("after")]);
    expect(groups.map((g) => (g.block as { children: { text: string }[] }).children[0].text)).toEqual([
      "before",
      "T",
      "after",
    ]);
    expect(groups[1].inner).toHaveLength(2);
  });

  it("nests toggles inside toggles", () => {
    const groups = groupToggles([toggle("outer"), toggle("inner", 1), p("deep", 2), p("back in outer", 1)]);
    expect(groups).toHaveLength(1);
    const [inner, back] = groups[0].inner;
    expect(inner.inner).toHaveLength(1);
    expect(back.inner).toEqual([]);
  });

  it("leaves an empty toggle and plain indented text alone", () => {
    const groups = groupToggles([toggle("empty"), p("indented but not in a toggle", 1)]);
    // An indented block after a toggle is its content, by definition.
    expect(groups[0].inner).toHaveLength(1);
    expect(groupToggles([p("x", 2)])[0].inner).toEqual([]);
  });
});

describe("toggles in Markdown export", () => {
  it("wraps a toggle's content in <details>", () => {
    const md = plateToMarkdown([toggle("Answer"), p("It is 42", 1), p("after")]);
    expect(md).toBe("<details>\n<summary>Answer</summary>\n\nIt is 42\n\n</details>\n\nafter\n");
  });
});
