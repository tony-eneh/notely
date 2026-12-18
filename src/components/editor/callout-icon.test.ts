import { describe, expect, it } from "vitest";
import { calloutIconName } from "./callout-icon";

describe("calloutIconName", () => {
  it("defaults to the lightbulb when a callout has no icon", () => {
    expect(calloutIconName(undefined)).toBe("lightbulb");
    expect(calloutIconName("")).toBe("lightbulb");
  });

  it("accepts icon names", () => {
    expect(calloutIconName("info")).toBe("info");
    expect(calloutIconName("triangle-alert")).toBe("triangle-alert");
  });

  it("maps emoji stored in older notes, with or without the variation selector", () => {
    expect(calloutIconName("\u{1F4A1}")).toBe("lightbulb");
    expect(calloutIconName("\u26A0\uFE0F")).toBe("triangle-alert");
    expect(calloutIconName("\u26A0")).toBe("triangle-alert");
    expect(calloutIconName("\u2705")).toBe("circle-check");
  });

  it("falls back to the lightbulb for anything unknown", () => {
    expect(calloutIconName("\u{1F984}")).toBe("lightbulb");
    expect(calloutIconName(42)).toBe("lightbulb");
  });
});
