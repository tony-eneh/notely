"use client";

import posthog from "posthog-js";
import { useSyncExternalStore } from "react";
import { maskReplayText, scrubEvent } from "@/lib/analytics-privacy";

/**
 * Product analytics (PostHog), in the shared Joypinness project. Off unless
 * NEXT_PUBLIC_POSTHOG_KEY is set, so dev, tests and previews without the key
 * send nothing.
 *
 * Consent: nothing is stored on the device until the visitor answers the
 * cookie notice. "Accept" turns on normal tracking (cookie); "Decline" keeps
 * anonymous, cookieless counts only.
 *
 * Never send what people type: ids, counts and choices only. Note content,
 * titles, transcripts, search text and tag names stay out (see
 * analytics-privacy.ts for how URLs, page titles and replays are cleaned).
 */
const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;

export const analyticsEnabled = !!KEY;

export type Consent = "granted" | "denied" | "pending";

let consent: Consent = "granted";
const listeners = new Set<() => void>();
function setConsentState(next: Consent) {
  consent = next;
  listeners.forEach((l) => l());
}

export function useConsent(): Consent {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => consent,
    () => "granted",
  );
}

let started = false;

const SITE_TAGS = { site: "notely", surface: "web" } as const;

export function initAnalytics() {
  if (!KEY || started) return;
  started = true;
  posthog.init(KEY, {
    // Same-origin proxy (next.config.ts rewrites) so blockers drop fewer events.
    api_host: "/ingest",
    ui_host: "https://us.posthog.com",
    defaults: "2025-05-24",
    person_profiles: "identified_only",
    cookieless_mode: "on_reject",
    // App Router: pageviews are sent on each route change by trackPageview.
    capture_pageview: false,
    capture_pageleave: true,
    // Clicks are counted without the text or attributes of what was clicked
    // (a note card's text is its title and preview).
    mask_all_text: true,
    mask_all_element_attributes: true,
    session_recording: {
      maskAllInputs: true,
      // Every text node goes through maskTextFn: readable on product pages,
      // stars wherever notes, titles, tags or collections can show. The note
      // editor and title field are also blocked outright (ph-no-capture).
      maskTextSelector: "*",
      maskTextFn: (text) => maskReplayText(text, location.pathname),
    },
    before_send: (event) => {
      if (!event) return event;
      // Declining switches PostHog to memory-only storage, which drops
      // registered properties, so the tags are also set on every event here.
      event.properties = { ...event.properties, ...SITE_TAGS };
      return scrubEvent(event, location.pathname, location.origin);
    },
  });
  // One PostHog project holds every Joypinness site and product; tag this one.
  posthog.register(SITE_TAGS);
  setConsentState(posthog.get_explicit_consent_status());
}

// PostHog drops events while the notice is unanswered; the page the visitor
// answered on is counted once they answer.
let unsentPageview: string | undefined;

export function setConsent(granted: boolean) {
  if (!KEY || !started) return;
  if (granted) posthog.opt_in_capturing();
  else posthog.opt_out_capturing();
  setConsentState(granted ? "granted" : "denied");
  if (unsentPageview) {
    posthog.capture("$pageview", { $current_url: unsentPageview });
    unsentPageview = undefined;
  }
}

/** Show the cookie notice again so the visitor can change their answer. */
export function openCookieSettings() {
  if (!KEY || !started) return;
  posthog.clear_opt_in_out_capturing();
  setConsentState("pending");
}

export type Props = Record<string, string | number | boolean | null | undefined>;

export function track(event: string, props?: Props) {
  if (KEY && started) posthog.capture(event, props);
}

export function trackPageview(url: string) {
  if (!KEY || !started) return;
  if (consent === "pending") unsentPageview = url;
  else posthog.capture("$pageview", { $current_url: url });
}

/** Links this browser to the signed-in account: the Clerk user id only, never email or name. */
export function identify(userId: string, signedUpAt?: Date | null) {
  if (!KEY || !started) return;
  // Repeat calls with the same id are no-ops in posthog-js.
  posthog.identify(userId, undefined, signedUpAt ? { signed_up_at: signedUpAt.toISOString() } : undefined);
}

/** Forgets the account on sign-out, so the next person on this browser starts fresh. */
export function resetIdentity() {
  if (!KEY || !started) return;
  // reset() also forgets the cookie answer, which would silently stop capture
  // (cookieless "pending") without showing the notice again: put it back.
  const answer = posthog.get_explicit_consent_status();
  posthog.reset();
  if (answer === "granted") posthog.opt_in_capturing({ captureEventName: false });
  else if (answer === "denied") posthog.opt_out_capturing();
  posthog.register(SITE_TAGS);
}

/** True when this browser was identified as an account earlier (e.g. before a sign-out reload). */
export function wasIdentified() {
  return KEY && started ? posthog.get_property("$user_state") === "identified" : false;
}
