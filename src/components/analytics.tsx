"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { Cookie } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  analyticsEnabled,
  identify,
  initAnalytics,
  openCookieSettings,
  resetIdentity,
  setConsent,
  track,
  trackPageview,
  useConsent,
  wasIdentified,
} from "@/lib/analytics";
import { REVEAL, TRANSITION } from "@/lib/motion";

function Pageviews() {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  // Wait for Clerk, so Identity (rendered first) has identified or reset the
  // visitor before the page is counted, and the pageview lands on the right person.
  const { isLoaded } = useAuth();
  const lastSent = useRef<string | null>(null);
  useEffect(() => {
    if (!isLoaded) return;
    initAnalytics();
    const url = `${location.origin}${pathname}${query ? `?${query}` : ""}`;
    // Clerk reports isLoaded false and true again while it switches sessions.
    if (url === lastSent.current) return;
    lastSent.current = url;
    // Search text and tag names are redacted from URLs before sending.
    trackPageview(url);
  }, [isLoaded, pathname, query]);
  return null;
}

/** A sign-up counts as new when the account is this young. */
const NEW_ACCOUNT_MS = 10 * 60_000;
const SIGNED_UP_KEY = "notely-signed-up";

/** identify() with the Clerk user id on sign-in, reset() on sign-out, signed_up once per new account. */
function Identity() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const consent = useConsent();
  const was = useRef<boolean | undefined>(undefined);

  useEffect(() => {
    if (!isLoaded) return;
    initAnalytics();
    if (isSignedIn && user) {
      identify(user.id, user.createdAt);
      const fresh = Date.now() - (user.createdAt?.getTime() ?? 0) < NEW_ACCOUNT_MS;
      if (fresh && sessionStorage.getItem(SIGNED_UP_KEY) !== user.id) {
        sessionStorage.setItem(SIGNED_UP_KEY, user.id);
        track("signed_up");
      } else if (was.current === false) {
        track("signed_in");
      }
    } else if (!isSignedIn && (was.current || wasIdentified())) {
      resetIdentity();
    }
    was.current = !!isSignedIn;
    // consent: a visitor who accepts after signing in is identified then.
  }, [isLoaded, isSignedIn, user, consent]);

  return null;
}

function CookieNotice() {
  const consent = useConsent();
  const reduced = useReducedMotion();
  const show = analyticsEnabled && consent === "pending";
  const rise = reduced ? 0 : REVEAL.rise;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="cookie-notice"
          role="region"
          aria-label="Cookie notice"
          data-testid="cookie-notice"
          initial={{ opacity: 0, y: rise }}
          animate={{ opacity: 1, y: 0, transition: TRANSITION.base }}
          exit={{ opacity: 0, y: rise, transition: TRANSITION.fast }}
          className="fixed inset-x-0 bottom-0 z-[60] border-t border-border/60 bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.25)] backdrop-blur-md sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-md sm:rounded-xl sm:border sm:pb-0"
        >
          <div className="flex flex-col gap-3 p-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
                <Cookie className="h-4 w-4" />
              </span>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We count visits and feature use to improve Notely. Accept to allow an analytics cookie, or decline for
                anonymous counts only.{" "}
                <Link href="/privacy#cookies" className="font-medium text-foreground underline underline-offset-4">
                  Privacy
                </Link>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
              <Button variant="outline" className="min-h-11 sm:min-h-9" onClick={() => setConsent(false)}>
                Decline
              </Button>
              <Button className="min-h-11 sm:min-h-9" onClick={() => setConsent(true)}>
                Accept
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The privacy page's way back to the cookie notice. Renders nothing when analytics is off. */
export function CookieSettings() {
  if (!analyticsEnabled) return null;
  return (
    <p>
      You can change your answer at any time:{" "}
      <Button variant="outline" size="sm" className="ml-1 min-h-11 sm:min-h-8" onClick={openCookieSettings}>
        <Cookie className="h-4 w-4" />
        Cookie settings
      </Button>
    </p>
  );
}

export function Analytics() {
  if (!analyticsEnabled) return null;
  return (
    <Suspense fallback={null}>
      <Identity />
      <Pageviews />
      <CookieNotice />
    </Suspense>
  );
}
