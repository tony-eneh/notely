import { Fragment } from "react";

const PREVIEW_LENGTH = 120;

/**
 * A preview of `text` around the first match of `query`, so a hit deep in a
 * long note is visible on its card. Without a match it is just the start.
 */
export function previewAround(text: string, query?: string): string {
  const q = query?.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 40) return text.slice(0, PREVIEW_LENGTH);

  const start = Math.max(0, at - 40);
  return `…${text.slice(start, start + PREVIEW_LENGTH).trimStart()}`;
}

/** Wraps every case-insensitive occurrence of `query` in <mark>. */
export function Highlight({ text, query }: { text: string; query?: string }) {
  const q = query?.trim();
  if (!q) return <>{text}</>;

  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(needle);

  while (at !== -1) {
    if (at > from) parts.push(<Fragment key={from}>{text.slice(from, at)}</Fragment>);
    parts.push(
      <mark key={`m${at}`} className="rounded-sm bg-primary/20 px-0.5 text-foreground">
        {text.slice(at, at + needle.length)}
      </mark>
    );
    from = at + needle.length;
    at = lower.indexOf(needle, from);
  }
  if (from < text.length) parts.push(<Fragment key={from}>{text.slice(from)}</Fragment>);

  return <>{parts}</>;
}
