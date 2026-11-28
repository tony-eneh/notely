import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { generateText } from "ai";
import { defaultModel, aiErrorResponse, CONTINUE_SYSTEM, continuePrompt } from "@/lib/ai";
import { extractPlainText } from "@/lib/content";
import { consumeAiQuota } from "@/lib/ai-quota";

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { content } = await request.json();

    // Extract plain text for context
    const plainText = extractPlainText(content);

    if (!plainText.trim()) {
      return NextResponse.json(
        { error: "Write something first so the AI has context to continue." },
        { status: 400 }
      );
    }

    const overQuota = await consumeAiQuota(userId, "text");
    if (overQuota) return overQuota;

    // Not streamed: a streamed response reports upstream failures mid-body
    // as a 200 with no text. The editor streams through ./stream and comes
    // here only to learn why a stream ended empty.
    const { text } = await generateText({
      model: defaultModel,
      system: CONTINUE_SYSTEM,
      prompt: continuePrompt(plainText),
    });

    return NextResponse.json({ completion: text });
  } catch (error) {
    const { status, body } = aiErrorResponse("AI_COMPLETE", error);
    return NextResponse.json(body, { status });
  }
}
