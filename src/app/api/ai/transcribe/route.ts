import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import OpenAI from "openai";
import { AUDIO_ROUTE_PREFIX, deleteObject, putObject, voiceNotePrefix } from "@/lib/storage";
import { consumeAiQuota } from "@/lib/ai-quota";
import { generateText } from "ai";
import { defaultModel } from "@/lib/ai";

/**
 * Removes filler words, false starts and repeats from a spoken transcript,
 * keeping the speaker's words and meaning. Falls back to the raw text.
 */
async function tidyTranscript(text: string): Promise<string> {
  if (text.trim().split(/\s+/).length < 8) return text;
  try {
    const { text: tidy } = await generateText({
      model: defaultModel,
      system:
        "You clean up a voice-note transcript. Remove filler words (um, uh, like, you know), false starts and accidental repetitions, fix punctuation, and break it into paragraphs where the topic changes. Keep the speaker's own words, meaning and language. Do not summarise, add or reorder anything. Return only the cleaned transcript.",
      prompt: text,
    });
    return tidy.trim() || text;
  } catch (error) {
    console.error("[TRANSCRIBE] tidy failed, keeping the raw transcript", error);
    return text;
  }
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: Request) {
  // Set once the upload succeeds, so a failed transcription can remove it.
  let uploadedKey: string | null = null;
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get form data with audio file
    const formData = await request.formData();
    const audioFile = formData.get("audio") as File;

    if (!audioFile) {
      return NextResponse.json(
        { error: "No audio file provided" },
        { status: 400 }
      );
    }

    // Vercel rejects bodies over 4.5MB before this runs, so a larger limit
    // here was never reachable. The recorder targets 32kbps (~2.4MB for its
    // ten minute cap) and checks the same limit before uploading.
    const maxSize = 4 * 1024 * 1024;
    if (audioFile.size > maxSize) {
      return NextResponse.json(
        { error: "Audio file too large. The limit is 4MB." },
        { status: 400 }
      );
    }

    // Validate file type
    const allowedTypes = [
      "audio/webm",
      "audio/mp4",
      "audio/mpeg",
      "audio/mp3",
      "audio/wav",
      "audio/ogg",
    ];
    
    // Browsers may append codec parameters ("audio/webm;codecs=opus").
    const baseType = audioFile.type.split(";")[0].trim();
    if (!allowedTypes.includes(baseType)) {
      return NextResponse.json(
        { error: `Invalid audio format. Supported: ${allowedTypes.join(", ")}` },
        { status: 400 }
      );
    }

    const overQuota = await consumeAiQuota(userId, "transcribe");
    if (overQuota) return overQuota;

    console.log("[TRANSCRIBE] Processing audio file:", {
      name: audioFile.name,
      type: audioFile.type,
      size: audioFile.size,
    });

    // Upload to the private R2 bucket; the note stores the app route, not a public URL
    const extension = audioFile.name.includes(".") ? audioFile.name.split(".").pop() : "webm";
    const key = `${voiceNotePrefix(userId)}${Date.now()}-${randomUUID()}.${extension}`;
    await putObject(key, new Uint8Array(await audioFile.arrayBuffer()), baseType);
    uploadedKey = key;
    const audioUrl = `${AUDIO_ROUTE_PREFIX}${key}`;

    console.log("[TRANSCRIBE] Uploaded to R2:", key);

    // Transcribe with OpenAI Whisper
    // Note: Whisper API requires File or Blob, not a URL
    const transcription = await openai.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-1",
      response_format: "verbose_json",
    });

    // verbose_json adds language and duration, which the SDK's base type omits.
    const details = transcription as { language?: string; duration?: number };

    console.log("[TRANSCRIBE] Transcription completed:", {
      text: transcription.text.substring(0, 100) + "...",
      language: details.language || "unknown",
    });

    // Prefer Whisper's measured duration, then the recorder's clock. The old
    // size-based estimate (1MB per minute) was far off for Opus voice.
    const whisperDuration = Number(details.duration);
    const clientDuration = Number(formData.get("duration"));
    const audioDuration =
      Number.isFinite(whisperDuration) && whisperDuration > 0
        ? whisperDuration
        : Number.isFinite(clientDuration) && clientDuration > 0
          ? Math.min(clientDuration, 60 * 60)
          : null;

    const tidy = formData.get("tidy") === "1";
    const text = tidy ? await tidyTranscript(transcription.text) : transcription.text;

    // From here the client owns the file through the note it saves.
    uploadedKey = null;

    return NextResponse.json({
      success: true,
      transcription: text,
      rawTranscription: transcription.text,
      language: details.language || "unknown",
      audioUrl,
      audioSize: audioFile.size,
      audioDuration,
    });
  } catch (error) {
    console.error("[TRANSCRIBE]", error);

    // No transcription means no note will ever point at the upload.
    if (uploadedKey) {
      await deleteObject(uploadedKey).catch((cleanupError) =>
        console.error("[TRANSCRIBE] cleanup failed", uploadedKey, cleanupError)
      );
    }
    
    // Handle OpenAI API errors
    if (error && typeof error === 'object' && 'status' in error) {
      const apiError = error as { status: number; code?: string; message?: string };
      
      // Quota exceeded
      if (apiError.status === 429 || apiError.code === 'insufficient_quota') {
        return NextResponse.json(
          { 
            error: "AI service quota exceeded. Please check your OpenAI API billing and usage limits.",
            code: "quota_exceeded"
          },
          { status: 429 }
        );
      }
      
      // Rate limit
      if (apiError.code === 'rate_limit_exceeded') {
        return NextResponse.json(
          { 
            error: "Too many requests. Please wait a moment and try again.",
            code: "rate_limit"
          },
          { status: 429 }
        );
      }
    }
    
    // Handle generic OpenAI errors
    if (error instanceof Error && error.message.includes("audio")) {
      return NextResponse.json(
        { 
          error: "Audio transcription failed. Please try again with a clearer recording.",
          code: "transcription_failed"
        },
        { status: 500 }
      );
    }
    
    return NextResponse.json(
      { 
        error: "Failed to process audio. Please try again.",
        code: "processing_failed"
      },
      { status: 500 }
    );
  }
}
