import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { DURATION, EASE_OUT_CSS, REVEAL, staggerDelay } from "./motion";

describe("motion tokens", () => {
  it("uses the shared fast/base/slow durations", () => {
    expect(DURATION).toEqual({ fast: 0.15, base: 0.25, slow: 0.4 });
  });

  it("mirrors the tokens as CSS variables in globals.css", () => {
    const css = readFileSync(
      fileURLToPath(new URL("../app/globals.css", import.meta.url)),
      "utf8",
    );
    expect(css).toContain(`--motion-fast: ${DURATION.fast * 1000}ms;`);
    expect(css).toContain(`--motion-base: ${DURATION.base * 1000}ms;`);
    expect(css).toContain(`--motion-slow: ${DURATION.slow * 1000}ms;`);
    expect(css).toContain(`--ease-out: ${EASE_OUT_CSS};`);
  });

  it("keeps the reveal subtle", () => {
    expect(REVEAL.rise).toBe(12);
    expect(REVEAL.amount).toBe(0.2);
  });
});

describe("staggerDelay", () => {
  it("starts at zero", () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(-3)).toBe(0);
    expect(staggerDelay(Number.NaN)).toBe(0);
  });

  it("grows one step per item", () => {
    expect(staggerDelay(1)).toBeCloseTo(REVEAL.step);
    expect(staggerDelay(3)).toBeCloseTo(REVEAL.step * 3);
  });

  it("caps at maxSteps so long lists don't crawl", () => {
    const cap = REVEAL.step * REVEAL.maxSteps;
    expect(staggerDelay(REVEAL.maxSteps)).toBeCloseTo(cap);
    expect(staggerDelay(100)).toBeCloseTo(cap);
  });
});
