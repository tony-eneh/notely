"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  OPEN_SEARCH_EVENT,
  OPEN_SHORTCUTS_EVENT,
  SHORTCUTS,
  isMod,
  isOverlayOpen,
  isTypingTarget,
} from "@/lib/shortcuts";

const GO_TO: Record<string, string> = {
  a: "/notes",
  f: "/notes?filter=favorites",
  r: "/notes?filter=archive",
  t: "/notes?filter=trash",
  q: "/ask",
  s: "/settings",
};

// How long after "g" the second key of a go-to sequence is accepted.
const SEQUENCE_MS = 1200;

/** App-wide shortcuts and the "?" cheat sheet. Mounted once in the dashboard. */
export function KeyboardShortcuts() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [helpOpen, setHelpOpen] = useState(false);
  const pendingG = useRef<number | null>(null);

  // New notes started from a collection view belong to that collection.
  const folderId = pathname === "/notes" ? searchParams.get("folderId") : null;

  useEffect(() => {
    const newNote = () =>
      router.push(
        folderId ? `/notes/new?folderId=${encodeURIComponent(folderId)}` : "/notes/new"
      );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;

      // Chords that work even while typing.
      if (isMod(e) && e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        newNote();
        return;
      }
      if (isMod(e) && e.key === "/") {
        e.preventDefault();
        setHelpOpen((open) => !open);
        return;
      }

      // Single keys only when not typing and nothing modal is open.
      if (isTypingTarget(e.target) || isOverlayOpen()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (pendingG.current && Date.now() - pendingG.current < SEQUENCE_MS) {
        pendingG.current = null;
        // Claimed even when unknown, so "G then S" never also stars a note.
        e.preventDefault();
        const href = GO_TO[e.key.toLowerCase()];
        if (href) router.push(href);
        return;
      }

      switch (e.key) {
        case "g":
          e.preventDefault();
          pendingG.current = Date.now();
          break;
        case "?":
          e.preventDefault();
          setHelpOpen(true);
          break;
        case "/":
          e.preventDefault();
          window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
          break;
        case "c":
          e.preventDefault();
          newNote();
          break;
      }
    };

    const openHelp = () => setHelpOpen(true);

    // Capture phase, so these run before the list's own keys and their
    // preventDefault() tells the list to stand down.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, openHelp);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, openHelp);
    };
  }, [router, folderId]);

  return (
    <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
      <DialogContent className="sm:max-w-[640px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            On a Mac, use Cmd in place of Ctrl and Option in place of Alt.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 sm:grid-cols-2">
          {SHORTCUTS.map((group) => (
            <section key={group.title} className={group.title === "Anywhere" ? "sm:row-span-2" : ""}>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                {group.title}
              </h3>
              <ul className="space-y-1.5">
                {group.items.map((item) => (
                  <li
                    key={`${item.label}-${item.keys.join("+")}`}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span>{item.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((key, i) => (
                        <Fragment key={key + i}>
                          {i > 0 && item.keys[0] !== "G" && (
                            <span className="text-xs text-muted-foreground">+</span>
                          )}
                          {i > 0 && item.keys[0] === "G" && (
                            <span className="text-xs text-muted-foreground">then</span>
                          )}
                          <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                            {key}
                          </kbd>
                        </Fragment>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
