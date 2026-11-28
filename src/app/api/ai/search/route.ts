import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { embed, embedMany, cosineSimilarity } from "ai";
import { embeddingModel, defaultModel, aiErrorResponse } from "@/lib/ai";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { consumeAiQuota } from "@/lib/ai-quota";
import { semanticRank } from "@/lib/embeddings";
import { Note, Folder, Tag } from "@/types";

interface NoteWithRelations extends Note {
  folder: Folder | null;
  tags: Tag[];
}

interface NoteWithScore {
  note: NoteWithRelations;
  similarity: number;
}

// Upper bound on notes embedded for one semantic query.
const MAX_SEMANTIC_CANDIDATES = 100;

// Embedding a batch plus a follow-up completion can exceed the 10s default.
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { query, useAi = false, folderId, filter } = await request.json();

    // Optional scope: one collection, Favorites or the Archive.
    const scope: Prisma.NoteWhereInput = {
      deletedAt: null,
      isArchived: filter === "archive",
      ...(filter === "favorites" ? { isFavorite: true } : {}),
      ...(typeof folderId === "string" && folderId ? { folderId } : {}),
    };

    if (!query || query.trim().length === 0) {
      return NextResponse.json({ error: "Query is required" }, { status: 400 });
    }

    if (useAi) {
      const overQuota = await consumeAiQuota(userId, "text");
      if (overQuota) return overQuota;

      // AI-powered semantic search
      return await semanticSearch(userId, query, scope);
    } else {
      // Regular text search
      return await textSearch(userId, query, scope);
    }
  } catch (error) {
    const { status, body } = aiErrorResponse("AI_SEARCH", error);
    return NextResponse.json(body, { status });
  }
}

// Regular text search using database
async function textSearch(userId: string, query: string, scope: Prisma.NoteWhereInput) {
  const notes = await db.note.findMany({
    where: {
      ...scope,
      userId,
      OR: [
        { title: { contains: query, mode: "insensitive" } },
        { plainText: { contains: query, mode: "insensitive" } },
      ],
    },
    include: {
      folder: true,
      tags: true,
    },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ notes, type: "text" });
}

// AI-powered semantic search using embeddings
async function semanticSearch(userId: string, query: string, scope: Prisma.NoteWhereInput) {
  let relevantNotes: (NoteWithRelations & { relevanceScore: number })[];
  try {
    relevantNotes = await rankWithStoredEmbeddings(userId, query, scope);
  } catch (error) {
    // Only a database problem (pgvector missing before the migration ran)
    // falls back; an OpenAI failure would just fail again.
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) &&
      !(error instanceof Prisma.PrismaClientUnknownRequestError)
    ) {
      throw error;
    }
    console.warn("[AI_SEARCH] stored embeddings unavailable, using in-memory ranking", error);
    relevantNotes = await rankInMemory(userId, query, scope);
  }

  // Generate a helpful response about the search results
  let aiResponse = "";
  if (relevantNotes.length > 0) {
    const { text } = await generateText({
      model: defaultModel,
      system: "You are a helpful assistant. Briefly explain what notes were found based on the user's query. Be concise (1-2 sentences).",
      prompt: `User searched for: "${query}"\nFound ${relevantNotes.length} relevant notes with titles: ${relevantNotes.map((n) => n.title).join(", ")}`,
    });
    aiResponse = text;
  }

  return NextResponse.json({
    notes: relevantNotes,
    type: "semantic",
    aiResponse,
  });
}


const MIN_SIMILARITY = 0.3;

/** Ranks every note in scope via pgvector (see lib/embeddings.ts). */
async function rankWithStoredEmbeddings(
  userId: string,
  query: string,
  scope: Prisma.NoteWhereInput
) {
  const candidates = await db.note.findMany({
    where: { ...scope, userId, plainText: { not: null } },
    select: { id: true, title: true, plainText: true },
  });
  const hits = (await semanticRank(userId, query, candidates, 20))
    .filter((h) => h.similarity > MIN_SIMILARITY)
    .slice(0, 10);
  if (!hits.length) return [];

  const notes = await db.note.findMany({
    where: { userId, id: { in: hits.map((h) => h.id) } },
    omit: { content: true },
    include: { folder: true, tags: true },
  });
  const byId = new Map(notes.map((n) => [n.id, n]));
  return hits.flatMap((h) => {
    const note = byId.get(h.id);
    return note
      ? [{ ...(note as unknown as NoteWithRelations), relevanceScore: Math.round(h.similarity * 100) }]
      : [];
  });
}

/**
 * The previous approach, kept as a fallback: embed the newest notes on
 * every request and compare in memory. Capped to stay inside the time limit.
 */
async function rankInMemory(userId: string, query: string, scope: Prisma.NoteWhereInput) {
  const allNotes = await db.note.findMany({
    where: { ...scope, userId, plainText: { not: null } },
    omit: { content: true },
    include: { folder: true, tags: true },
    orderBy: { updatedAt: "desc" },
    take: MAX_SEMANTIC_CANDIDATES,
  });
  if (allNotes.length === 0) return [];

  const { embedding: queryEmbedding } = await embed({ model: embeddingModel, value: query });
  const { embeddings: noteEmbeddings } = await embedMany({
    model: embeddingModel,
    values: allNotes.map((note) => `${note.title}\n${note.plainText || ""}`.slice(0, 8000)),
  });

  const scored: NoteWithScore[] = allNotes.map((note, index) => ({
    note: note as unknown as NoteWithRelations,
    similarity: cosineSimilarity(queryEmbedding, noteEmbeddings[index]),
  }));

  return scored
    .filter(({ similarity }) => similarity > MIN_SIMILARITY)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 10)
    .map(({ note, similarity }) => ({ ...note, relevanceScore: Math.round(similarity * 100) }));
}
