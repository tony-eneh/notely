import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { ensureUser } from "@/lib/user";
import { extractPlainText } from "@/lib/content";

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
    const blocks: { type: string; children: Inline[] }[] = [];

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

    const plainText = extractPlainText(blocks);

    const note = await db.note.create({
      data: {
        title: sharedTitle || "Untitled",
        content: blocks,
        plainText,
        userId,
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
