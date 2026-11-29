import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { ensureUser } from "@/lib/user";
import { extractPlainText } from "@/lib/content";
import { randomUUID } from "crypto";
import OpenAI from "openai";
import { Prisma } from "@prisma/client";
import { consumeAiQuota } from "@/lib/ai-quota";
import {
  AUDIO_ROUTE_PREFIX,
  IMAGE_ROUTE_PREFIX,
  imagePrefix,
  putObject,
  voiceNotePrefix,
} from "@/lib/storage";

// Transcribing a shared recording can take a while.
export const maxDuration = 60;

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/** Whisper for a shared audio file; null when over quota or it fails. */
async function transcribeShared(userId: string, file: File) {
  if (await consumeAiQuota(userId, "transcribe")) return null;
  try {
    const result = await openai.audio.transcriptions.create({
      file,
      model: "whisper-1",
      response_format: "verbose_json",
    });
    const duration = Number((result as { duration?: number }).duration);
    return { text: result.text, duration: Number.isFinite(duration) ? duration : null };
  } catch (error) {
    console.error("[SHARE_TARGET] transcription failed", error);
    return null;
  }
}

const URL_PATTERN = /https?:\/\/[^\s<>"]+/i;

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function firstLine(text: string): string {
  const line = text.split("\n")[0]?.trim() ?? "";
  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
}

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      // If unauthenticated, direct to sign-in with return to notes.
      // 303 so the browser follows up with GET rather than replaying the POST.
      return NextResponse.redirect(
        new URL("/sign-in?redirect_url=/notes", request.url),
        303
      );
    }

    const formData = await request.formData();
    const field = (name: string) => {
      const value = formData.get(name);
      return typeof value === "string" ? value.trim() : "";
    };
    let sharedText = field("text");
    let sharedUrl = field("url");

    // Many Android apps send the link in "text" and leave "url" empty, or
    // put "Some headline https://..." in text. Pull the link out either way.
    if (!sharedUrl) {
      const found = sharedText.match(URL_PATTERN);
      if (found) {
        sharedUrl = found[0];
        sharedText = sharedText.replace(found[0], "").trim();
      }
    }
    if (sharedUrl && !isHttpUrl(sharedUrl)) sharedUrl = "";

    const sharedTitle =
      field("title") ||
      firstLine(sharedText) ||
      (sharedUrl ? new URL(sharedUrl).hostname.replace(/^www\./, "") : "") ||
      "Shared item";

    // Ensure user exists (webhook may not have run yet)
    await ensureUser(userId);

    type Inline = { text: string } | { type: "a"; url: string; children: { text: string }[] };
    const blocks: { type: string; url?: string; children: Inline[] }[] = [];

    blocks.push({
      type: "h2",
      children: [{ text: sharedTitle }],
    });

    // When the title came from the text's first line, don't repeat it.
    const body =
      !field("title") && sharedText.startsWith(sharedTitle)
        ? sharedText.slice(sharedTitle.length).trim()
        : sharedText;

    if (body) {
      for (const paragraph of body.split(/\n{2,}/)) {
        if (paragraph.trim()) {
          blocks.push({ type: "p", children: [{ text: paragraph.trim() }] });
        }
      }
    }

    if (sharedUrl) {
      // A real link node, so it is clickable in the editor.
      blocks.push({
        type: "p",
        children: [
          { text: "Source: " },
          { type: "a", url: sharedUrl, children: [{ text: sharedUrl }] },
          { text: "" },
        ],
      });
    }

    if (blocks.length === 0) {
      blocks.push({ type: "p", children: [{ text: "" }] });
    }

    // Shared files: images go into the note, one audio file becomes its
    // voice recording (transcribed when possible). Everything arrives in one
    // request, so the 4.5MB body limit covers all of it together.
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    const voice: { audioUrl?: string; audioSize?: number; audioDuration?: number | null; transcriptionStatus?: string } = {};
    for (const file of files.slice(0, 10)) {
      const type = file.type.split(";")[0].trim();
      try {
        if (IMAGE_TYPES[type]) {
          const key = `${imagePrefix(userId)}${Date.now()}-${randomUUID()}.${IMAGE_TYPES[type]}`;
          await putObject(key, new Uint8Array(await file.arrayBuffer()), type);
          blocks.push({ type: "img", url: `${IMAGE_ROUTE_PREFIX}${key}`, children: [{ text: "" }] });
        } else if (type.startsWith("audio/") && !voice.audioUrl) {
          const named = file.name.split(".").pop() ?? "";
          const extension = /^[a-z0-9]{1,5}$/i.test(named) && file.name.includes(".") ? named : "m4a";
          const key = `${voiceNotePrefix(userId)}${Date.now()}-${randomUUID()}.${extension}`;
          await putObject(key, new Uint8Array(await file.arrayBuffer()), type);
          voice.audioUrl = `${AUDIO_ROUTE_PREFIX}${key}`;
          voice.audioSize = file.size;
          voice.transcriptionStatus = "none";
          const transcript = await transcribeShared(userId, file);
          if (transcript) {
            voice.audioDuration = transcript.duration;
            voice.transcriptionStatus = "completed";
            for (const paragraph of transcript.text.split(/\n{2,}/)) {
              if (paragraph.trim()) blocks.push({ type: "p", children: [{ text: paragraph.trim() }] });
            }
          }
        }
      } catch (error) {
        console.error("[SHARE_TARGET] file skipped", file.name, error);
      }
    }

    const plainText = extractPlainText(blocks);

    const note = await db.note.create({
      data: {
        title: sharedTitle || "Untitled",
        content: blocks as Prisma.InputJsonValue,
        plainText,
        userId,
        ...voice,
      },
      include: {
        folder: true,
        tags: true,
      },
    });

    // Redirect to the newly created note. 303 (See Other) turns the share
    // POST into a GET; the default 307 would replay the POST against the note
    // page, which only handles GET.
    return NextResponse.redirect(new URL(`/notes/${note.id}`, request.url), 303);
  } catch (error) {
    console.error("[SHARE_TARGET_POST]", error);
    return NextResponse.redirect(new URL("/notes?share=failed", request.url), 303);
  }
}
