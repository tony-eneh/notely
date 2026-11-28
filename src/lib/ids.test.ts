import { describe, expect, it } from "vitest";
import { isClientNoteId, newNoteId } from "./ids";

describe("newNoteId", () => {
  it("makes cuid-shaped ids the server accepts", () => {
    const ids = new Set(Array.from({ length: 1000 }, newNoteId));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(isClientNoteId(id)).toBe(true);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "c123", "x" + "a".repeat(24), "c" + "A".repeat(24), "c" + "a".repeat(40), 5, null]) {
      expect(isClientNoteId(bad)).toBe(false);
    }
  });
});
