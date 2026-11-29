"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

const POLL_MS = 60_000;

/**
 * While the app is open, checks once a minute for reminders that came due
 * and shows each as a toast and, with permission, a system notification.
 * (Push delivery when the app is closed needs the cron route scheduled.)
 */
export function RemindersWatcher() {
  const router = useRouter();

  useEffect(() => {
    let stopped = false;

    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const response = await fetch("/api/reminders").catch(() => null);
      if (!response?.ok || stopped) return;
      const due: { id: string; title: string }[] = await response.json();
      if (!due.length) return;

      for (const note of due) {
        const title = note.title || "Untitled";
        toast(`Reminder: ${title}`, {
          duration: 15_000,
          action: { label: "Open", onClick: () => router.push(`/notes/${note.id}`) },
        });
        if ("Notification" in window && Notification.permission === "granted") {
          const registration = await navigator.serviceWorker?.getRegistration();
          void registration?.showNotification("Reminder", {
            body: title,
            icon: "/icon-192x192.png",
            data: { url: `/notes/${note.id}` },
            tag: `reminder-${note.id}`,
          });
        }
      }
      await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: due.map((n) => n.id) }),
      }).catch(() => undefined);
    };

    void check();
    const timer = setInterval(check, POLL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  return null;
}
