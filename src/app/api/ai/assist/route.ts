import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { generateText } from "ai";
import { defaultModel, aiErrorResponse } from "@/lib/ai";
import { consumeAiQuota } from "@/lib/ai-quota";

// Smaller AI helpers for the editor, behind one route:
//   rewrite  { text, instruction }  -> { text }
//   title    { text }               -> { title }
//   actions  { text }               -> { items: string[] }
//   tags     { text, existing[] }   -> { tags: string[] }

const MAX_INPUT = 12_000;

const REWRITES: Record<string, string> = {
  improve: "Improve the writing: clearer, smoother, same meaning and length.",
  shorten: "Make it noticeably shorter while keeping the key points.",
  expand: "Expand it with a little more detail, in the same voice.",
  grammar: "Fix spelling, grammar and punctuation only. Change nothing else.",
  friendly: "Rewrite it in a warmer, friendlier tone.",
  formal: "Rewrite it in a more formal, professional tone.",
};

const SAME_LANGUAGE =
  "Write in the same language as the input unless told otherwise. Return only the result, no preamble, no quotes.";

function lines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]\])\s*/i, "").trim())
    .filter(Boolean);
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const task = body.task as string;
    const text = typeof body.text === "string" ? body.text.slice(0, MAX_INPUT).trim() : "";
    if (!text) {
      return NextResponse.json({ error: "There is no text to work with yet." }, { status: 400 });
    }

    if (task === "rewrite") {
      const translateTo =
        typeof body.language === "string" && body.language.trim() ? body.language.trim().slice(0, 40) : null;
      const instruction = translateTo
        ? `Translate it into ${translateTo}. Keep the meaning and tone.`
        : REWRITES[body.instruction as string];
      if (!instruction) {
        return NextResponse.json({ error: "Unknown rewrite" }, { status: 400 });
      }
      const overQuota = await consumeAiQuota(userId, "text");
      if (overQuota) return overQuota;

      const { text: result } = await generateText({
        model: defaultModel,
        system: `You edit a passage from the user's note. ${instruction} Use plain text, no Markdown. ${translateTo ? "Return only the translation." : SAME_LANGUAGE}`,
        prompt: text,
      });
      return NextResponse.json({ text: result.trim() });
    }

    if (task === "title") {
      const overQuota = await consumeAiQuota(userId, "text");
      if (overQuota) return overQuota;
      const { text: result } = await generateText({
        model: defaultModel,
        system: `Suggest a short, specific title (2 to 7 words) for this note. No quotes, no trailing punctuation. ${SAME_LANGUAGE}`,
        prompt: text,
      });
      return NextResponse.json({ title: result.trim().replace(/^["'“]|["'”.]$/g, "").slice(0, 120) });
    }

    if (task === "actions") {
      const overQuota = await consumeAiQuota(userId, "text");
      if (overQuota) return overQuota;
      const { text: result } = await generateText({
        model: defaultModel,
        system: `List the concrete action items (tasks someone should do) in this note, one per line, each starting with a verb. At most 12. If there are none, reply with exactly NONE. ${SAME_LANGUAGE}`,
        prompt: text,
      });
      const items = result.trim() === "NONE" ? [] : lines(result).slice(0, 12);
      return NextResponse.json({ items });
    }

    if (task === "tags") {
      const existing: string[] = Array.isArray(body.existing)
        ? body.existing.filter((t: unknown) => typeof t === "string").slice(0, 200)
        : [];
      const overQuota = await consumeAiQuota(userId, "text");
      if (overQuota) return overQuota;
      const { text: result } = await generateText({
        model: defaultModel,
        system: `Suggest 1 to 4 short tags (one or two words, lowercase) for this note, one per line, no # sign. Prefer reusing these existing tags when they fit: ${existing.join(", ") || "(none yet)"}.`,
        prompt: text,
      });
      const tags = [...new Set(lines(result).map((t) => t.replace(/^#/, "").toLowerCase().slice(0, 40)))].slice(0, 4);
      return NextResponse.json({ tags });
    }

    return NextResponse.json({ error: "Unknown task" }, { status: 400 });
  } catch (error) {
    const { status, body } = aiErrorResponse("AI_ASSIST", error);
    return NextResponse.json(body, { status });
  }
}
