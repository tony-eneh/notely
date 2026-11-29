/** True when a key press is going into a text field or the editor. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/** True while a modal dialog or menu is open, which should own the keyboard. */
export function isOverlayOpen(): boolean {
  return Boolean(
    document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')
  );
}

/** Ctrl on Windows/Linux, Cmd on macOS. */
export function isMod(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey;
}

export const OPEN_SEARCH_EVENT = "notely:open-search";
export const OPEN_SHORTCUTS_EVENT = "notely:open-shortcuts";

export interface ShortcutGroup {
  title: string;
  items: { keys: string[]; label: string }[];
}

export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: "Anywhere",
    items: [
      { keys: ["Ctrl", "K"], label: "Search and commands" },
      { keys: ["/"], label: "Search notes" },
      { keys: ["C"], label: "New note" },
      { keys: ["Ctrl", "Alt", "N"], label: "New note" },
      { keys: ["Ctrl", "\\"], label: "Toggle sidebar" },
      { keys: ["G", "A"], label: "Go to All Notes" },
      { keys: ["G", "F"], label: "Go to Favorites" },
      { keys: ["G", "R"], label: "Go to Archive" },
      { keys: ["G", "T"], label: "Go to Trash" },
      { keys: ["G", "Q"], label: "Ask your notes" },
      { keys: ["G", "S"], label: "Go to Settings" },
      { keys: ["?"], label: "Show keyboard shortcuts" },
    ],
  },
  {
    title: "Note list",
    items: [
      { keys: ["J"], label: "Next note" },
      { keys: ["K"], label: "Previous note" },
      { keys: ["Enter"], label: "Open note" },
      { keys: ["S"], label: "Star / unstar" },
      { keys: ["P"], label: "Pin / unpin" },
      { keys: ["E"], label: "Archive / unarchive" },
      { keys: ["Delete"], label: "Move to Trash (with undo)" },
      { keys: ["X"], label: "Select for bulk actions" },
      { keys: ["Esc"], label: "Clear the selection" },
    ],
  },
  {
    title: "Editor",
    items: [
      { keys: ["Ctrl", "S"], label: "Save now" },
      { keys: ["Ctrl", "J"], label: "AI: continue writing" },
      { keys: ["Ctrl", "Alt", "V"], label: "Record a voice note" },
      { keys: ["Ctrl", "Shift", "F"], label: "Focus mode" },
      { keys: ["Ctrl", "Alt", "S"], label: "Star / unstar the note" },
      { keys: ["Ctrl", "Alt", "M"], label: "Move to a collection" },
      { keys: ["Ctrl", "B"], label: "Bold" },
      { keys: ["Ctrl", "I"], label: "Italic" },
      { keys: ["Ctrl", "U"], label: "Underline" },
      { keys: ["/"], label: "Insert block (at line start)" },
      { keys: ["Tab"], label: "Indent (nests a line inside a toggle)" },
      { keys: ["Shift", "Tab"], label: "Outdent" },
      { keys: ["Esc"], label: "Back to the list (from the title)" },
    ],
  },
];
