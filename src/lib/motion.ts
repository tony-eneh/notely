/**
 * Motion tokens shared by every animation in Notely.
 *
 * Mirrored as CSS custom properties in globals.css (`--motion-fast`,
 * `--motion-base`, `--motion-slow`, `--ease-out`) so Tailwind classes and
 * motion/react transitions move at the same speed and on the same curve.
 */

/** Durations in seconds (motion/react). CSS mirrors are in milliseconds. */
export const DURATION = {
  fast: 0.15,
  base: 0.25,
  slow: 0.4,
} as const;

/** The one ease-out curve. Same numbers as `--ease-out` in globals.css. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const EASE_OUT_CSS = `cubic-bezier(${EASE_OUT.join(", ")})`;

/** Ready-made transitions for motion/react `transition` props. */
export const TRANSITION = {
  fast: { duration: DURATION.fast, ease: EASE_OUT },
  base: { duration: DURATION.base, ease: EASE_OUT },
  slow: { duration: DURATION.slow, ease: EASE_OUT },
} as const;

/** Scroll reveal settings for public pages. */
export const REVEAL = {
  /** Pixels an item rises while it fades in. */
  rise: 12,
  /** Share of the element that must be visible before it reveals. */
  amount: 0.2,
  /** Seconds between siblings in a stagger. */
  step: 0.05,
  /** Stagger stops growing after this many steps so long lists don't crawl. */
  maxSteps: 6,
} as const;

/** Press feedback scale for buttons and cards. */
export const PRESS_SCALE = 0.98;

/**
 * Delay for the nth item of a staggered group, capped at `maxSteps` steps.
 */
export function staggerDelay(
  index: number,
  step: number = REVEAL.step,
  maxSteps: number = REVEAL.maxSteps,
): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), maxSteps) * step;
}
