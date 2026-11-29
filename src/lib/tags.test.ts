import { describe, expect, it } from "vitest";
import { normalizeTagNames, userTagsConnectOrCreate } from "./tags";

describe("normalizeTagNames", () => {
  it("leaves the tags alone when none were sent", () => {
    expect(normalizeTagNames(undefined)).toBeUndefined();
    expect(normalizeTagNames("work")).toBeUndefined();
  });

  it("trims, strips a leading #, drops blanks and non-strings, and dedupes", () => {
    expect(normalizeTagNames([" work ", "#work", "", "  ", 3, null, "home"])).toEqual([
      "work",
      "home",
    ]);
  });

  it("caps tag length and count", () => {
    expect(normalizeTagNames(["x".repeat(50)])).toEqual(["x".repeat(40)]);
    const many = Array.from({ length: 30 }, (_, i) => `t${i}`);
    expect(normalizeTagNames(many)).toHaveLength(20);
  });
});

describe("userTagsConnectOrCreate", () => {
  it("scopes both the lookup and the create to the user", () => {
    expect(userTagsConnectOrCreate("u1", ["work"])).toEqual([
      { where: { userId_name: { userId: "u1", name: "work" } }, create: { name: "work", userId: "u1" } },
    ]);
  });
});
