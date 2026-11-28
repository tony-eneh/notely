import { embed, embedMany } from "ai";
import { db } from "@/lib/db";
import { embeddingModel } from "@/lib/ai";
import { summarySourceHash } from "@/lib/content";

// Notes are embedded lazily, when a search needs them: autosave runs about
// once a second while typing, so embedding on save would call OpenAI on
// every pause. A note is re-embedded only when its text hash changes.

/**
 * How many stale notes one search will embed before answering. At ~2k
 * tokens each this keeps a batch under OpenAI's 300k tokens per request;
 * a large backlog fills in over the next few searches.
 */
const MAX_EMBED_PER_SEARCH = 100;
const MAX_CHARS = 8000;

interface Candidate {
  id: string;
  title: string;
  plainText: string | null;
}

const textFor = (note: Candidate) => `${note.title}\n${note.plainText ?? ""}`.slice(0, MAX_CHARS);
const toVector = (values: number[]) => `[${values.join(",")}]`;

/** Brings the stored embeddings of these notes up to date. */
async function refreshEmbeddings(userId: string, candidates: Candidate[]): Promise<void> {
  if (!candidates.length) return;
  const stored = await db.$queryRaw<{ noteId: string; textHash: string }[]>`
    SELECT "noteId", "textHash" FROM "NoteEmbedding" WHERE "userId" = ${userId}`;
  const known = new Map(stored.map((r) => [r.noteId, r.textHash]));

  const stale = candidates
    .map((note) => ({ note, text: textFor(note) }))
    .map((entry) => ({ ...entry, hash: summarySourceHash(entry.text) }))
    .filter(({ note, hash }) => known.get(note.id) !== hash)
    .slice(0, MAX_EMBED_PER_SEARCH);
  if (!stale.length) return;

  const { embeddings } = await embedMany({
    model: embeddingModel,
    values: stale.map((s) => s.text),
  });

  await db.$transaction(
    stale.map(({ note, hash }, i) =>
      db.$executeRaw`
        INSERT INTO "NoteEmbedding" ("noteId", "userId", "textHash", "embedding", "updatedAt")
        VALUES (${note.id}, ${userId}, ${hash}, ${toVector(embeddings[i])}::vector, now())
        ON CONFLICT ("noteId") DO UPDATE
          SET "textHash" = EXCLUDED."textHash",
              "embedding" = EXCLUDED."embedding",
              "updatedAt" = now()`
    )
  );
}

/**
 * Ranks the candidate notes by similarity to the query using the stored
 * vectors. Returns note ids with a 0 to 1 similarity, best first.
 * Throws if pgvector isn't available, so the caller can fall back.
 */
export async function semanticRank(
  userId: string,
  query: string,
  candidates: Candidate[],
  limit = 10
): Promise<{ id: string; similarity: number }[]> {
  if (!candidates.length) return [];
  await refreshEmbeddings(userId, candidates);

  const { embedding } = await embed({ model: embeddingModel, value: query });
  const ids = candidates.map((c) => c.id);
  const rows = await db.$queryRaw<{ noteId: string; similarity: number }[]>`
    SELECT "noteId", 1 - ("embedding" <=> ${toVector(embedding)}::vector) AS similarity
    FROM "NoteEmbedding"
    WHERE "userId" = ${userId} AND "noteId" = ANY(${ids})
    ORDER BY "embedding" <=> ${toVector(embedding)}::vector
    LIMIT ${limit}`;

  return rows.map((r) => ({ id: r.noteId, similarity: Number(r.similarity) }));
}
