import { describe, expect, it } from "vitest";
import { finishedHashtags, newHashtags } from "./hashtags";

describe("finishedHashtags", () => {
  it("finds hashtags followed by a space or punctuation", () => {
    expect([...finishedHashtags("Plan #launch, then #Q4-review. Ask (#team)")]).toEqual([
      "launch",
      "q4-review",
      "team",
    ]);
  });

  it("ignores ones still being typed, numbers and C#", () => {
    expect([...finishedHashtags("still typing #ide")]).toEqual([]);
    expect([...finishedHashtags("issue #12 and C# code ")]).toEqual([]);
  });

  it("handles non-Latin letters", () => {
    expect([...finishedHashtags("#café #日本 ")]).toEqual(["café", "日本"]);
  });
});

describe("newHashtags", () => {
  it("returns only the hashtags that just appeared", () => {
    expect(newHashtags("old #a ", "old #a and #b ")).toEqual(["b"]);
    expect(newHashtags("#a ", "#a ")).toEqual([]);
  });
});
