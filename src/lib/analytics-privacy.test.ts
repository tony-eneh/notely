import { describe, expect, it } from "vitest";
import { isPublicPath, maskReplayText, sanitizeUrl, scrubEvent } from "./analytics-privacy";

const ORIGIN = "https://notely.joypinness.com";

describe("isPublicPath", () => {
  it("treats the landing, privacy and auth pages as public", () => {
    for (const path of ["/", "/privacy", "/sign-in", "/sign-in/factor-one", "/sign-up", "/sign-up/verify"]) {
      expect(isPublicPath(path)).toBe(true);
    }
  });

  it("treats the app and shared notes as user content", () => {
    for (const path of ["/notes", "/notes/abc", "/s/tok123", "/ask", "/settings", "/print/abc", "/sign-input"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });
});

describe("sanitizeUrl", () => {
  it("redacts search text and tag names but keeps choices and campaign tags", () => {
    const out = sanitizeUrl(`${ORIGIN}/notes?q=my+secret&tag=health&filter=favorites&folderId=f1&utm_source=devwithtony`, ORIGIN);
    const url = new URL(out);
    expect(url.searchParams.get("q")).toBe("redacted");
    expect(url.searchParams.get("tag")).toBe("redacted");
    expect(url.searchParams.get("filter")).toBe("favorites");
    expect(url.searchParams.get("folderId")).toBe("f1");
    expect(url.searchParams.get("utm_source")).toBe("devwithtony");
    expect(out).not.toContain("secret");
  });

  it("redacts Clerk sign-in tickets", () => {
    const out = sanitizeUrl(`${ORIGIN}/sign-in?__clerk_ticket=eyJabc&redirect_url=%2Fnotes`, ORIGIN);
    expect(out).not.toContain("eyJabc");
    expect(new URL(out).searchParams.get("redirect_url")).toBe("/notes");
  });

  it("hides share tokens", () => {
    expect(sanitizeUrl(`${ORIGIN}/s/AbC123xyz`, ORIGIN)).toBe(`${ORIGIN}/s/:token`);
    expect(sanitizeUrl("/api/s/AbC123xyz/images/k.png", ORIGIN)).toBe("/api/s/:token/images/k.png");
  });

  it("leaves clean URLs, paths and non-URLs untouched", () => {
    expect(sanitizeUrl(`${ORIGIN}/notes/abc`, ORIGIN)).toBe(`${ORIGIN}/notes/abc`);
    expect(sanitizeUrl("/notes", ORIGIN)).toBe("/notes");
    expect(sanitizeUrl("$direct", ORIGIN)).toBe("$direct");
    expect(sanitizeUrl("https://www.google.com/", ORIGIN)).toBe("https://www.google.com/");
  });
});

describe("scrubEvent", () => {
  it("cleans URL properties, person properties and private page titles", () => {
    const event = {
      properties: {
        $current_url: `${ORIGIN}/notes?q=diary`,
        $pathname: "/s/tok",
        title: "My diary",
        $set_once: { $initial_current_url: `${ORIGIN}/notes?tag=private` },
        site: "notely",
      },
      $set: { $referrer: `${ORIGIN}/notes?q=x` },
    };
    scrubEvent(event, "/notes", ORIGIN);
    expect(event.properties.$current_url).toBe(`${ORIGIN}/notes?q=redacted`);
    expect(event.properties.$pathname).toBe("/s/:token");
    expect(event.properties).not.toHaveProperty("title");
    expect((event.properties.$set_once as Record<string, string>).$initial_current_url).toBe(
      `${ORIGIN}/notes?tag=redacted`,
    );
    expect(event.$set.$referrer).toBe(`${ORIGIN}/notes?q=redacted`);
    expect(event.properties.site).toBe("notely");
  });

  it("keeps the title on public pages", () => {
    const event = { properties: { title: "Notely" } };
    scrubEvent(event, "/", ORIGIN);
    expect(event.properties.title).toBe("Notely");
  });

  it("cleans Clerk tickets and share tokens from web vitals and replay hrefs", () => {
    const event = {
      properties: {
        $web_vitals_LCP_event: {
          $current_url: `${ORIGIN}/notes?__clerk_ticket=secret`,
          navigationURL: `${ORIGIN}/sign-in?__clerk_ticket=secret`,
        },
        $snapshot_data: [
          { type: 4, data: { href: `${ORIGIN}/s/tok?__clerk_ticket=secret` } },
          { type: 3, data: { href: "untouched" } },
          null,
        ],
      },
    };
    scrubEvent(event, "/notes", ORIGIN);
    const vital = event.properties.$web_vitals_LCP_event;
    expect(vital.$current_url).toBe(`${ORIGIN}/notes?__clerk_ticket=redacted`);
    expect(vital.navigationURL).toBe(`${ORIGIN}/sign-in?__clerk_ticket=redacted`);
    const [meta, other] = event.properties.$snapshot_data as Array<{ data: { href: string } }>;
    expect(meta.data.href).toBe(`${ORIGIN}/s/:token?__clerk_ticket=redacted`);
    expect(other.data.href).toBe("untouched");
    expect(JSON.stringify(event)).not.toContain("secret");
  });
});

describe("maskReplayText", () => {
  it("masks text outside public pages, keeping whitespace", () => {
    expect(maskReplayText("Dear diary", "/notes/abc")).toBe("**** *****");
    expect(maskReplayText("Where your thoughts", "/")).toBe("Where your thoughts");
  });
});
