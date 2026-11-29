import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { streamText } from "ai";
import { defaultModel, CONTINUE_SYSTEM, continuePrompt } from "@/lib/ai";
import { extractPlainText } from "@/lib/content";
import { consumeAiQuota } from "@/lib/ai-quota";

// POST /api/ai/complete/stream { content } -> text/plain stream
// The continuation token by token, so the editor can show it as it is
// written. An upstream failure ends the stream empty; the client then asks
// the non-streaming route, which reports the reason.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { content } = await request.json().catch(() => ({}));
  const plainText = extractPlainText(content);
  if (!plainText.trim()) {
    return NextResponse.json(
      { error: "Write something first so the AI has context to continue." },
      { status: 400 }
    );
  }

  const overQuota = await consumeAiQuota(userId, "text");
  if (overQuota) return overQuota;

  const result = streamText({
    model: defaultModel,
    system: CONTINUE_SYSTEM,
    // Only the end matters for continuing; keep long notes cheap.
    prompt: continuePrompt(plainText.slice(-6000)),
    onError: ({ error }) => console.error("[AI_COMPLETE_STREAM]", error),
  });

  return result.toTextStreamResponse();
}
