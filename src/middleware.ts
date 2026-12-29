import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhooks(.*)",
  "/manifest.json",
  "/privacy",
  // The PostHog proxy (next.config.ts rewrites); the matcher skips it too.
  "/ingest(.*)",
  // The Web Share Target POST handles its own auth: auth.protect() answers
  // non-document requests with a 404 and bounces navigations through a
  // handshake that will not carry the shared form data, so a signed-out share
  // would dead-end instead of reaching the route's redirect to sign-in.
  "/share-target",
  // Public read-only pages for notes shared by link.
  "/s/(.*)",
  // Images of notes shared by link; the route checks the token and note.
  "/api/s/(.*)",
  // Called by a scheduler, not a browser; checks CRON_SECRET itself.
  "/api/cron(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|ingest|[^?]*\\.(?:html?|css|js(?!on)|json|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
