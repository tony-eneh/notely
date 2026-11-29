import { db } from "@/lib/db";

/**
 * Normalises a client-supplied folderId and checks it belongs to the user.
 *
 * Returns `undefined` when the field was not sent (leave the note as is),
 * `null` when the client asked to clear it, the id when it is the user's own
 * folder, and `false` when it names a folder the user does not own.
 */
export async function resolveOwnedFolderId(
  userId: string,
  folderId: unknown
): Promise<string | null | undefined | false> {
  if (folderId === undefined) return undefined;
  if (folderId === null || folderId === "") return null;
  if (typeof folderId !== "string") return false;

  const folder = await db.folder.findFirst({
    where: { id: folderId, userId },
    select: { id: true },
  });

  return folder ? folder.id : false;
}
