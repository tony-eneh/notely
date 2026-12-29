/**
 * What Notely keeps out of analytics. Pure helpers, so they can be tested
 * without loading posthog-js.
 *
 * Notes, titles, transcripts, search text and tag names are what people type,
 * so none of them may reach PostHog: not in event properties, not in URLs,
 * not in page titles and not as readable text in session replays.
 */

/** Pages whose text is product copy, not user content. Replays show it as is. */
export function isPublicPath(path: string): boolean {
  return (
    path === "/" ||
    path === "/privacy" ||
    path === "/sign-in" ||
    path.startsWith("/sign-in/") ||
    path === "/sign-up" ||
    path.startsWith("/sign-up/")
  );
}

/** Query params that carry typed text: the search box and tag names. Clerk's `__clerk*` params are redacted too. */
const TYPED_PARAMS = ["q", "tag"];

/** Share links are secrets: anyone holding one can read the note. */
const SHARE_PATH = /^\/(api\/)?s\/[^/]+/;

/**
 * Removes typed text, share tokens and Clerk tickets from a URL or path. Leaves campaign
 * tags (utm_*), ids and choices (filter, folderId, ai) alone. Anything that
 * does not parse as a URL is returned unchanged.
 */
export function sanitizeUrl(value: string, origin = "http://localhost"): string {
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return value;
  }
  const relative = !/^[a-z][a-z0-9+.-]*:/i.test(value);
  let changed = false;
  if (SHARE_PATH.test(url.pathname)) {
    url.pathname = url.pathname.replace(SHARE_PATH, (m) => (m.startsWith("/api/") ? "/api/s/:token" : "/s/:token"));
    changed = true;
  }
  for (const key of TYPED_PARAMS) {
    if (url.searchParams.has(key)) {
      url.searchParams.set(key, "redacted");
      changed = true;
    }
  }
  // Clerk's sign-in tickets and handshake params are credentials.
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith("__clerk")) {
      url.searchParams.set(key, "redacted");
      changed = true;
    }
  }
  if (!changed) return value;
  return relative ? `${url.pathname}${url.search}${url.hash}` : url.toString();
}

const URL_PROPS = [
  "$current_url",
  "$pathname",
  "$referrer",
  "$initial_current_url",
  "$initial_pathname",
  "$initial_referrer",
  "$prev_pageview_pathname",
  "$session_entry_url",
  "$session_entry_pathname",
  "$session_entry_referrer",
];

type Props = Record<string, unknown>;

function scrubUrls(props: Props | undefined, origin: string) {
  if (!props) return;
  for (const key of URL_PROPS) {
    const value = props[key];
    if (typeof value === "string") props[key] = sanitizeUrl(value, origin);
  }
}

/**
 * Cleans an outgoing PostHog event in place and returns it. On pages that
 * show user content the page title (often a note title) is dropped too.
 */
export function scrubEvent<T extends { properties?: Props; $set?: Props; $set_once?: Props }>(
  event: T,
  path: string,
  origin: string,
): T {
  scrubUrls(event.properties, origin);
  scrubUrls(event.$set, origin);
  scrubUrls(event.$set_once, origin);
  const props = event.properties;
  if (props) {
    scrubUrls(props.$set as Props | undefined, origin);
    scrubUrls(props.$set_once as Props | undefined, origin);
    for (const [key, value] of Object.entries(props)) {
      // Web vitals carry their own copy of the page URL.
      if (/^\$web_vitals_.+_event$/.test(key) && value && typeof value === "object") {
        const vital = value as Props;
        scrubUrls(vital, origin);
        if (typeof vital.navigationURL === "string") {
          vital.navigationURL = sanitizeUrl(vital.navigationURL, origin);
        }
      }
    }
    // Replay meta records (rrweb type 4) hold the page URL as href.
    if (Array.isArray(props.$snapshot_data)) {
      for (const item of props.$snapshot_data as Array<Props | null>) {
        const data = item?.data as Props | undefined;
        if (item?.type === 4 && typeof data?.href === "string") {
          data.href = sanitizeUrl(data.href, origin);
        }
      }
    }
    if (!isPublicPath(path)) {
      delete props.title;
      delete props.$title;
    }
  }
  return event;
}

/** Replay text mask: product pages stay readable, everything else is stars. */
export function maskReplayText(text: string, path: string): string {
  return isPublicPath(path) ? text : text.replace(/\S/g, "*");
}
