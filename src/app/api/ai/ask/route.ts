import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { generateText } from "ai";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { defaultModel, aiErrorResponse } from "@/lib/ai";
import { consumeAiQuota } from "@/lib/ai-quota";
import { semanticRank } from "@/lib/embeddings";

export const maxDuration = 60;

const SOURCES = 6;
const EXCERPT_CHARS = 2000;

/** The notes most relevant to the question: by meaning, else by words. */
async function findSources(userId: string, question: string) {
  const scope = { userId, deletedAt: null, plainText: { not: null } };
  try {
    const candidates = await db.note.findMany({
      where: scope,
      select: { id: true, title: true, plainText: true },
    });
    const hits = (await semanticRank(userId, question, candidates, SOURCES)).filter(
      (h) => h.similarity > 0.2
    );
    const byId = new Map(candidates.map((c) => [c.id, c]));
    return hits.flatMap((h) => (byId.has(h.id) ? [byId.get(h.id)!] : []));
  } catch (error) {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) &&
      !(error instanceof Prisma.PrismaClientUnknownRequestError)
    ) {
      throw error;
    }
    // No vector table yet: fall back to notes containing the question's words.
    const words = question.split(/\s+/).filter((w) => w.length > 3).slice(0, 6);
    return db.note.findMany({
      where: {
        ...scope,
        OR: words.map((w) => ({ plainText: { contains: w, mode: "insensitive" as const } })),
      },
      select: { id: true, title: true, plainText: true },
      orderBy: { updatedAt: "desc" },
      take: SOURCES,
    });
  }
}

// POST /api/ai/ask { question, history? } -> { answer, sources: [{ id, title }] }
// history is the earlier exchanges ({ question, answer }[]), so follow-up
// questions ("and when was that?") make sense.
// Answers from the user's own notes and cites them as [1], [2], ...
export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 1000) : "";
    if (!question) {
      return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
    }

    const history: { question: string; answer: string }[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (h: unknown): h is { question: string; answer: string } =>
              !!h &&
              typeof (h as { question?: unknown }).question === "string" &&
              typeof (h as { answer?: unknown }).answer === "string"
          )
          .slice(-4)
          .map((h: { question: string; answer: string }) => ({
            question: h.question.slice(0, 1000),
            answer: h.answer.slice(0, 2000),
          }))
      : [];

    const overQuota = await consumeAiQuota(userId, "text");
    if (overQuota) return overQuota;

    // A follow-up alone ("why?") finds nothing; search with the previous
    // question too.
    const searchText = [history.at(-1)?.question, question].filter(Boolean).join("\n");
    const sources = await findSources(userId, searchText);
    if (!sources.length) {
      return NextResponse.json({
        answer: "I couldn't find anything in your notes about that.",
        sources: [],
      });
    }

    const context = sources
      .map((s, i) => `[${i + 1}] ${s.title || "Untitled"}\n${(s.plainText ?? "").slice(0, EXCERPT_CHARS)}`)
      .join("\n\n---\n\n");

    const { text } = await generateText({
      model: defaultModel,
      system: `You answer questions using only the user's notes below. Cite the notes you use with their numbers in square brackets, like [1] or [2][3], right after the claim. If the notes don't contain the answer, say so plainly instead of guessing. Be concise. Answer in the language of the question.

Notes:
${context}`,
      messages: [
        ...history.flatMap((h) => [
          { role: "user" as const, content: h.question },
          { role: "assistant" as const, content: h.answer },
        ]),
        { role: "user" as const, content: question },
      ],
    });

    return NextResponse.json({
      answer: text.trim(),
      sources: sources.map((s) => ({ id: s.id, title: s.title || "Untitled" })),
    });
  } catch (error) {
    const { status, body } = aiErrorResponse("AI_ASK", error);
    return NextResponse.json(body, { status });
  }
}
