"use client";

import { UserProfile } from "@clerk/nextjs";
import { Bell, BellRing, FileDown, Keyboard, Loader2, Monitor, Moon, Palette, Settings, ShieldCheck, Sun } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { usePush } from "@/hooks/use-push";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OPEN_SHORTCUTS_EVENT } from "@/lib/shortcuts";
import { useClerkTheme } from "@/components/theme/clerk-theme";
import { ImportExport } from "@/components/notes/import-export";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

function Section({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card-paper rounded-xl border border-border/50 p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <Icon className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">{title}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="shrink-0">{children}</div>
      </div>
    </section>
  );
}

export default function SettingsPage() {
  const { status, error, subscribe, sendTest } = usePush();
  const [isTesting, setIsTesting] = useState(false);
  const { theme: storedTheme, setTheme } = useTheme();
  // The stored theme only exists in the browser; render no choice on the
  // server and the first client pass so hydration matches.
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const theme = isClient ? storedTheme : undefined;
  const clerkTheme = useClerkTheme();

  const handleTest = async () => {
    try {
      setIsTesting(true);
      await sendTest();
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 md:px-10 lg:px-16">
      <div className="mb-10">
        <div className="mb-2 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
            <Settings className="h-5 w-5 text-primary" />
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
            Settings
          </h1>
        </div>
        <p className="ml-[52px] text-muted-foreground">
          Manage your account settings and preferences
        </p>
      </div>

      <div className="mb-8 grid gap-4">
        <Section icon={Palette} title="Appearance" description="Light, dark, or follow your device.">
          <div className="inline-flex rounded-lg border border-border/60 p-1">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                aria-pressed={theme === value}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                  theme === value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </Section>

        <Section
          icon={Keyboard}
          title="Keyboard shortcuts"
          description="Press ? anywhere outside a text field to see them."
        >
          <Button variant="outline" onClick={() => window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT))}>
            Show shortcuts
          </Button>
        </Section>

        <Section
          icon={FileDown}
          title="Export and import"
          description="Download every note as Markdown (a .zip, collections as folders), or bring .md files in as notes."
        >
          <ImportExport />
        </Section>

        <Section
          icon={Bell}
          title="Push notifications"
          description="Enable reminders and updates. Requires browser permission."
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              variant={status === "subscribed" ? "secondary" : "default"}
              onClick={subscribe}
              className={cn("gap-2", status === "subscribed" && "bg-emerald-600 text-white")}
            >
              {status === "subscribed" ? (
                <>
                  <BellRing className="h-4 w-4" />
                  Enabled
                </>
              ) : (
                <>
                  <Bell className="h-4 w-4" />
                  Enable
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={handleTest}
              disabled={status !== "subscribed" || isTesting}
              className="gap-2"
            >
              {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              Send test
            </Button>
          </div>
          {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
          <p className="mt-2 text-xs text-muted-foreground">Status: {status}</p>
        </Section>

        <Section
          icon={ShieldCheck}
          title="Privacy and cookies"
          description="What Notely collects, and where to change your cookie choice."
        >
          <Button asChild variant="outline">
            <Link href="/privacy#cookies">Privacy</Link>
          </Button>
        </Section>
      </div>

      <UserProfile
        appearance={{
          theme: clerkTheme,
          elements: {
            rootBox: "w-full",
            card: "shadow-none border rounded-lg",
          },
        }}
      />
    </div>
  );
}
