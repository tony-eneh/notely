import { db } from "@/lib/db";
import { deleteNoteAudio } from "@/lib/storage";

/** How long a note stays in the Trash before it is deleted for good. */
export const TRASH_RETENTION_DAYS = 30;

/**
 * Permanently deletes notes (and their recordings) given their rows.
 * Recordings are cleaned up after the rows, best effort.
 */
export async function hardDeleteNotes(
  userId: string,
  notes: { id: string; audioUrl: string | null }[]
): Promise<void> {
  if (!notes.length) return;
  await db.note.deleteMany({ where: { userId, id: { in: notes.map((n) => n.id) } } });
  await Promise.all(notes.map((n) => deleteNoteAudio(n.audioUrl, userId)));
}

/**
 * Deletes the user's notes that have been in the Trash longer than the
 * retention period. Run when the Trash is listed, so no scheduled job is
 * needed: expired notes are invisible everywhere else anyway.
 */
export async function purgeExpiredTrash(userId: string): Promise<void> {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const expired = await db.note.findMany({
    where: { userId, deletedAt: { lt: cutoff } },
    select: { id: true, audioUrl: true },
  });
  await hardDeleteNotes(userId, expired);
}
