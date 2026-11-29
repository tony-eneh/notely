import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractPlainText } from "@/lib/content";

// GET /api/notes/[id]/versions - The note's saved versions, newest first,
// with a short preview each. ?version=<id> returns that version in full.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const versionId = new URL(request.url).searchParams.get("version");

    if (versionId) {
      const version = await db.noteVersion.findFirst({
        where: { id: versionId, noteId: id, userId },
        select: { id: true, title: true, content: true, createdAt: true },
      });
      if (!version) {
        return NextResponse.json({ error: "Version not found" }, { status: 404 });
      }
      return NextResponse.json(version);
    }

    const versions = await db.noteVersion.findMany({
      where: { noteId: id, userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, content: true, createdAt: true },
    });

    return NextResponse.json(
      versions.map(({ content, ...v }) => {
        const text = extractPlainText(content);
        return {
          ...v,
          preview: text.slice(0, 160),
          words: text.split(/\s+/).filter(Boolean).length,
        };
      })
    );
  } catch (error) {
    console.error("[NOTE_VERSIONS]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
