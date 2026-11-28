import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { IMAGE_ROUTE_PREFIX, deleteNoteAudio, deleteObject, imagePrefix } from "@/lib/storage";

/** R2 keys of the user's uploaded images referenced in a note's content. */
function imageKeys(content: unknown, userId: string, out = new Set<string>()): Set<string> {
  if (Array.isArray(content)) {
    for (const node of content) imageKeys(node, userId, out);
  } else if (content && typeof content === "object") {
    const node = content as { type?: string; url?: unknown; children?: unknown };
    if (node.type === "img" && typeof node.url === "string" && node.url.startsWith(IMAGE_ROUTE_PREFIX)) {
      const key = node.url.slice(IMAGE_ROUTE_PREFIX.length);
      if (key.startsWith(imagePrefix(userId)) && !key.includes("..")) out.add(key);
    }
    imageKeys(node.children, userId, out);
  }
  return out;
}

/**
 * Deletes uploaded images that no remaining note of the user still shows
 * (a duplicated note shares its images with the original).
 */
async function deleteUnreferencedImages(userId: string, contents: unknown[]): Promise<void> {
  const keys = new Set<string>();
  for (const content of contents) imageKeys(content, userId, keys);
  for (const key of keys) {
    const pattern = `%${IMAGE_ROUTE_PREFIX}${key}%`;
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
  await deleteUnreferencedImages(
    userId,
    notes.map((n) => n.content)
  ).catch((error) => console.error("[TRASH] image cleanup failed", error));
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
