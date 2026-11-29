"use client";

import { useSyncExternalStore } from "react";

const QUEUED_KEY = "notely-sync-queued";

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
    window.removeEventListener("storage", callback);
  };
}

/**
 * Browser online state, read through useSyncExternalStore so the server
 * render (assumed online) and hydration agree without a setState-in-effect.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
}

/** Whether the service worker outbox has writes waiting (set by the editor). */
export function useQueuedSync(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(QUEUED_KEY) === "1",
    () => false
  );
}

export function clearQueuedSync(): void {
  localStorage.removeItem(QUEUED_KEY);
  // storage events only fire in other tabs; nudge this one's subscribers.
  window.dispatchEvent(new StorageEvent("storage", { key: QUEUED_KEY }));
}
