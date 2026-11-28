"use client";

import { createContext, useContext, useMemo } from "react";
import { Folder } from "@/types";

export interface FlatFolder {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  depth: number;
}

export interface TagSummary {
  id: string;
  name: string;
  color: string;
  /** Unarchived notes with this tag. */
  count: number;
}

interface FoldersContextValue {
  /** The user's tags, by name. */
  tags: TagSummary[];
  /** Top-level folders with their children, as the sidebar renders them. */
  folders: Folder[];
  /** Every folder in display order, for pickers like "Move to". */
  flat: FlatFolder[];
  byId: Map<string, FlatFolder>;
}

const FoldersContext = createContext<FoldersContextValue>({
  tags: [],
  folders: [],
  flat: [],
  byId: new Map(),
});

function flatten(folders: Folder[], depth = 0, out: FlatFolder[] = []): FlatFolder[] {
  for (const folder of folders) {
    out.push({ id: folder.id, name: folder.name, color: folder.color, icon: folder.icon, depth });
    if (folder.children?.length) flatten(folder.children, depth + 1, out);
  }
  return out;
}

/**
 * Shares the folders the dashboard layout loaded on the server, so the
 * sidebar, note cards and editor all read one list. `router.refresh()`
 * reloads it after a change.
 */
const NO_TAGS: TagSummary[] = [];

export function FoldersProvider({
  folders,
  tags = NO_TAGS,
  children,
}: {
  folders: Folder[];
  tags?: TagSummary[];
  children: React.ReactNode;
}) {
  const value = useMemo(() => {
    const flat = flatten(folders);
    return { tags, folders, flat, byId: new Map(flat.map((f) => [f.id, f])) };
  }, [folders, tags]);

  return <FoldersContext.Provider value={value}>{children}</FoldersContext.Provider>;
}

export function useFolders(): FoldersContextValue {
  return useContext(FoldersContext);
}

/** Fired after notes change outside the list's own hook (e.g. a sidebar drop). */
export const NOTES_CHANGED_EVENT = "notely:notes-changed";

/** Drag payload type for a note dragged from the list. */
export const NOTE_DRAG_TYPE = "application/x-notely-note";
