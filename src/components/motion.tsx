"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, MotionConfig, useIsPresent, useReducedMotion } from "motion/react";

import { REVEAL, TRANSITION, staggerDelay } from "@/lib/motion";

/**
 * The one motion module for Notely. Tokens live in `@/lib/motion` and are
 * mirrored as CSS variables in globals.css.
 *
 * - MotionProvider: honours the OS reduced-motion setting for every motion/react
 *   animation in the app (transforms are dropped, opacity stays).
 * - Reveal / Stagger: scroll reveals for public marketing sections only. They
 *   never hide content in server HTML: after hydration they hide just the items
 *   that start below the fold, then fade them in once as they scroll into view.
 * - PageTransition: an opacity-only fade on client navigation, skipped on the
 *   first page of a visit.
 */

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Hide the below-the-fold targets and fade each in once when it scrolls into
 * view. On-screen targets are never touched.
 */
function useScrollReveal(
  ref: React.RefObject<HTMLElement | null>,
  pickTargets: (root: HTMLElement) => HTMLElement[],
) {
  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion() || !("IntersectionObserver" in window)) return;

    const pending = new Set(
      pickTargets(root).filter(
        (el) => el.getBoundingClientRect().top >= window.innerHeight,
      ),
    );
    if (pending.size === 0) return;

    for (const el of pending) {
      el.style.opacity = "0";
      el.style.transform = `translateY(${REVEAL.rise}px)`;
    }

    // Items revealed in the same frame stagger together; the next frame
    // starts a new group.
    let batchIndex = 0;
    let batchFrame = 0;
    const controls: { stop: () => void }[] = [];

    const reveal = (el: HTMLElement) => {
      if (!pending.delete(el)) return;
      observer.unobserve(el);
      if (!batchFrame) {
        batchFrame = requestAnimationFrame(() => {
          batchIndex = 0;
          batchFrame = 0;
        });
      }
      const delay = staggerDelay(batchIndex++);
      const control = animate(
        el,
        { opacity: [0, 1], transform: [`translateY(${REVEAL.rise}px)`, "translateY(0px)"] },
        { ...TRANSITION.slow, delay },
      );
      controls.push(control);
      control.then(() => {
        el.style.opacity = "";
        el.style.transform = "";
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) reveal(entry.target as HTMLElement);
        }
      },
      { threshold: REVEAL.amount },
    );
    pending.forEach((el) => observer.observe(el));

    // IntersectionObserver can miss items after a fast programmatic scroll:
    // reveal anything whose top has passed 80% of the viewport.
    let scrollFrame = 0;
    const onScroll = () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        const limit = window.innerHeight * 0.8;
        for (const el of [...pending]) {
          if (el.getBoundingClientRect().top < limit) reveal(el);
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(batchFrame);
      controls.forEach((c) => c.stop());
      for (const el of pickTargets(root)) {
        el.style.opacity = "";
        el.style.transform = "";
      }
    };
  }, [ref, pickTargets]);
}

const selfTarget = (root: HTMLElement) => [root];
const childTargets = (root: HTMLElement) =>
  Array.from(root.children).filter((c): c is HTMLElement => c instanceof HTMLElement);

type RevealProps = {
  children: ReactNode;
  className?: string;
};

/** Fades one block up into view as it scrolls in. Public pages only. */
export function Reveal({ children, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref, selfTarget);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Reveals each direct child in turn (capped stagger). Public pages only. */
export function Stagger({ children, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref, childTargets);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/**
 * Cross-fade wrapper for state swaps inside AnimatePresence (give it a `key`).
 * A leaving child stops catching taps at once, so a quick second click lands
 * on the new state instead of the old one.
 */
export function PresenceFade({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const isPresent = useIsPresent();
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={TRANSITION.fast}
      style={{ pointerEvents: isPresent ? undefined : "none" }}
    >
      {children}
    </motion.div>
  );
}

// True once the first page of the visit has mounted on the client.
let hasMountedOnce = false;

/**
 * Opacity-only fade for client-side navigation. The first page of a visit
 * (and the server HTML) renders as-is, so nothing starts hidden.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [fade] = useState(() => typeof window !== "undefined" && hasMountedOnce);

  useEffect(() => {
    hasMountedOnce = true;
  }, []);

  return (
    <motion.div
      initial={fade && !reduced ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={TRANSITION.base}
    >
      {children}
    </motion.div>
  );
}
