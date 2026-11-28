import { describe, expect, it } from "vitest";
import { previewAround } from "./highlight";

describe("previewAround", () => {
  const text = `${"intro ".repeat(30)}the needle is here ${"outro ".repeat(30)}`;

  it("starts at the beginning when there is no query or the match is early", () => {
    expect(previewAround(text)).toBe(text.slice(0, 120));
    expect(previewAround("needle first and more", "needle")).toBe("needle first and more");
  });

  it("shows the text around a match deep in the note", () => {
    const preview = previewAround(text, "NEEDLE");
    expect(preview.startsWith("…")).toBe(true);
    expect(preview).toContain("the needle is here");
  });
});
