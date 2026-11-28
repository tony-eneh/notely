import { Prisma } from "@prisma/client";

const MAX_TAGS_PER_NOTE = 20;
const MAX_TAG_LENGTH = 40;

/** Cleans a client-supplied tag list: strings only, trimmed, deduped, capped. */
export function normalizeTagNames(tags: unknown): string[] | undefined {
  if (!Array.isArray(tags)) return undefined;
  const seen = new Set<string>();
  for (const tag of tags) {
    if (typeof tag !== "string") continue;
    const name = tag.trim().replace(/^#/, "").slice(0, MAX_TAG_LENGTH);
    if (name) seen.add(name);
    if (seen.size >= MAX_TAGS_PER_NOTE) break;
  }
  return [...seen];
}

/** connectOrCreate for the user's own tags (tag names are unique per user). */
export function userTagsConnectOrCreate(
  userId: string,
  names: string[]
): Prisma.TagCreateOrConnectWithoutNotesInput[] {
  return names.map((name) => ({
    where: { userId_name: { userId, name } },
    create: { name, userId },
  }));
}
