import { describe, expect, it } from "vitest";
import { extractPlainText, summarySourceHash } from "./content";

describe("extractPlainText", () => {
  it("joins blocks with newlines and inline children without", () => {
    const doc = [
      { type: "h1", children: [{ text: "Title" }] },
      {
        type: "p",
        children: [{ text: "Hello " }, { text: "world", bold: true }, { text: "!" }],
      },
    ];
    expect(extractPlainText(doc)).toBe("Title\nHello world!");
  });

  it("reads through nested elements like lists and links", () => {
    const doc = [
      {
        type: "ul",
        children: [
          { type: "li", children: [{ text: "one" }] },
          {
            type: "li",
            children: [{ text: "see " }, { type: "a", url: "https://x", children: [{ text: "link" }] }],
          },
        ],
      },
    ];
    expect(extractPlainText(doc)).toBe("onesee link");
  });

  it("returns an empty string for anything that is not a block array", () => {
    expect(extractPlainText(undefined)).toBe("");
    expect(extractPlainText(null)).toBe("");
    expect(extractPlainText({ type: "p" })).toBe("");
    expect(extractPlainText([{ type: "p", children: [{ text: "  " }] }])).toBe("");
  });
});

describe("summarySourceHash", () => {
  it("is stable for the same text and changes when the text does", () => {
    expect(summarySourceHash("a note")).toBe(summarySourceHash("a note"));
    expect(summarySourceHash("a note")).not.toBe(summarySourceHash("a note."));
  });

  it("is always 8 hex characters", () => {
    for (const text of ["", "x", "a much longer piece of text é中"]) {
      expect(summarySourceHash(text)).toMatch(/^[0-9a-f]{8}$/);
    }
  });
});
