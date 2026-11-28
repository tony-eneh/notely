import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  AUDIO_ROUTE_PREFIX,
  IMAGE_ROUTE_PREFIX,
  deleteNoteAudio,
  deleteObject,
  imagePrefix,
  voiceNotePrefix,
} from "@/lib/storage";

/**
 * R2 keys of the user's files referenced from a note's content: uploaded
 * images (img blocks) and voice recordings (audio blocks). Returned with
 * the app path that refers to each, for the still-in-use check.
 */
function fileKeys(content: unknown, userId: string, out = new Map<string, string>()): Map<string, string> {
  if (Array.isArray(content)) {
    for (const node of content) fileKeys(node, userId, out);
  } else if (content && typeof content === "object") {
    const node = content as { type?: string; url?: unknown; children?: unknown };
    const kinds = [
      { type: "img", route: IMAGE_ROUTE_PREFIX, prefix: imagePrefix(userId) },
      { type: "audio", route: AUDIO_ROUTE_PREFIX, prefix: voiceNotePrefix(userId) },
    ];
    for (const kind of kinds) {
      if (node.type === kind.type && typeof node.url === "string" && node.url.startsWith(kind.route)) {
        const key = node.url.slice(kind.route.length);
        if (key.startsWith(kind.prefix) && !key.includes("..")) out.set(key, node.url);
      }
    }
    fileKeys(node.children, userId, out);
  }
  return out;
}

/**
 * Deletes uploaded images and recordings that no remaining note of the
 * user still uses (a duplicated note shares them with the original).
 */
async function deleteUnreferencedFiles(userId: string, contents: unknown[]): Promise<void> {
  const keys = new Map<string, string>();
  for (const content of contents) fileKeys(content, userId, keys);
  for (const [key, path] of keys) {
    const pattern = `%${path}%`;
    const [stillUsed] = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Note" WHERE "userId" = ${userId} AND content::text LIKE ${pattern} LIMIT 1`;
    if (!stillUsed) {
      await deleteObject(key).catch((error) => console.error("[STORAGE_DELETE]", key, error));
    }
  }
}

/** How long a note stays in the Trash before it is deleted for good. */
export const TRASH_RETENTION_DAYS = 30;

/**
 * Permanently deletes notes (and their recordings) given their rows.
 * Recordings are cleaned up after the rows, best effort.
 */
export async function hardDeleteNotes(
  userId: string,
  notes: { id: string; audioUrl: string | null; content?: Prisma.JsonValue | null }[]
): Promise<void> {
  if (!notes.length) return;
  await db.note.deleteMany({ where: { userId, id: { in: notes.map((n) => n.id) } } });
  await Promise.all(notes.map((n) => deleteNoteAudio(n.audioUrl, userId)));
  await deleteUnreferencedFiles(
    userId,
    notes.map((n) => n.content)
  ).catch((error) => console.error("[TRASH] file cleanup failed", error));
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
    select: { id: true, audioUrl: true, content: true },
  });
  await hardDeleteNotes(userId, expired);
}
