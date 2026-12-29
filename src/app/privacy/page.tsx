import type { Metadata } from "next";
import Link from "next/link";
import { Feather } from "lucide-react";

import { CookieSettings } from "@/components/analytics";

const UPDATED = "29 December 2026";

export const metadata: Metadata = {
  title: "Privacy · Notely",
  description: "What Notely collects, why, and how to change your cookie choice.",
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="font-display text-2xl font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/40">
        <div className="mx-auto flex max-w-3xl items-center px-6 py-4">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <Feather className="h-4 w-4 text-primary" />
            Notely
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-10 px-6 py-12 text-base leading-relaxed text-muted-foreground">
        <div className="space-y-3">
          <h1 className="font-display text-4xl font-semibold text-foreground">Privacy</h1>
          <p className="text-sm">Last updated {UPDATED}</p>
          <p>
            Notely is run by Joypinness Technologies Ltd, Nigeria. This page explains what Notely collects and why.
            Questions or requests: <a className="text-foreground underline underline-offset-4" href="mailto:contact@joypinness.com">contact@joypinness.com</a>.
          </p>
        </div>

        <Section id="what-we-collect" title="What we collect">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="text-foreground">Your account.</strong> Your name and email address, handled by our
              sign-in provider.
            </li>
            <li>
              <strong className="text-foreground">Your notes.</strong> Notes, collections, tags, images and voice
              recordings are stored on our servers so you can reach them from any device. Notes you share by link can be
              read by anyone who has the link until you turn it off.
            </li>
            <li>
              <strong className="text-foreground">AI features.</strong> When you use summaries, autocomplete, search
              or transcription, the text or recording involved is sent to our AI provider to produce the result.
            </li>
            <li>
              <strong className="text-foreground">Usage.</strong> Which pages you open and which features you use, as
              described under Cookies and analytics below.
            </li>
          </ul>
        </Section>

        <Section id="cookies" title="Cookies and analytics">
          <p>
            We use PostHog, a product analytics service, to count visits, see where visitors come from and learn which
            features people use, such as creating, sharing or recording a note. We send ids, counts and choices. We
            never send the text, titles or transcripts of your notes, your search text or your tag names.
          </p>
          <p>
            If you accept cookies, PostHog sets a cookie so repeat visits count as one visitor, links usage to your
            account id once you sign in, and may record sessions with every field masked and the text of your notes
            hidden. If you decline, we only keep anonymous counts that are not linked to you or your device.
          </p>
          <CookieSettings />
        </Section>

        <Section id="your-choices" title="Your choices">
          <p>
            You can export every note from Settings and delete notes at any time. To get a copy of your data or have
            your account and data deleted, write to the address above. A current list of our service
            providers is available on request.
          </p>
        </Section>
      </main>
    </div>
  );
}
