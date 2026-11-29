// Remembers the notes list the user last looked at (a collection, filter or
// search), so leaving the editor returns there instead of to All Notes.
const KEY = "notely-last-list";

export function rememberListUrl(url: string): void {
  try {
    sessionStorage.setItem(KEY, url);
  } catch {
    // Storage can be unavailable (private mode quotas); fall back to /notes.
  }
}

export function lastListUrl(): string {
  try {
    const url = sessionStorage.getItem(KEY);
    return url && url.startsWith("/notes") ? url : "/notes";
  } catch {
    return "/notes";
  }
}
