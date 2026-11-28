import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// A version is the state a note was in before a burst of editing. Autosave
// fires about once a second while typing, so one snapshot per window keeps
// history useful without a row per keystroke.
export const VERSION_INTERVAL_MS = 10 * 60 * 1000;
export const MAX_VERSIONS_PER_NOTE = 50;

interface NoteState {
  id: string;
  userId: string;
  title: string;
  content: Prisma.JsonValue | null;
}

/**
 * Called before a note's title or content is overwritten. Saves the current
 * (about to be replaced) state as a version, unless one was saved recently,
 * and trims the oldest versions beyond the cap.
 */
export async function snapshotBeforeChange(note: NoteState, force = false): Promise<void> {
  const latest = await db.noteVersion.findFirst({
    where: { noteId: note.id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (!force && latest && Date.now() - latest.createdAt.getTime() < VERSION_INTERVAL_MS) return;

  await db.noteVersion.create({
    data: {
      noteId: note.id,
      userId: note.userId,
      title: note.title,
      content: note.content ?? Prisma.JsonNull,
    },
  });

  const stale = await db.noteVersion.findMany({
    where: { noteId: note.id },
    orderBy: { createdAt: "desc" },
    skip: MAX_VERSIONS_PER_NOTE,
    select: { id: true },
  });
  if (stale.length) {
    await db.noteVersion.deleteMany({ where: { id: { in: stale.map((v) => v.id) } } });
  }
}
