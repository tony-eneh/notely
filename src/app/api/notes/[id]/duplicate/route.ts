import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// POST /api/notes/[id]/duplicate - Copy a note (title, content, collection,
// tags). The voice recording is not copied: both notes would point at one
// file, and deleting either note deletes the file.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const source = await db.note.findFirst({
      where: { id, userId },
      include: { tags: { select: { id: true } } },
    });
    if (!source) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const title = `${source.title || "Untitled"} (copy)`.slice(0, 300);
    const note = await db.note.create({
      data: {
        title,
        content: source.content ?? Prisma.JsonNull,
        plainText: source.plainText,
        userId,
        folderId: source.folderId,
        tags: source.tags.length ? { connect: source.tags } : undefined,
      },
      include: { folder: true, tags: true },
    });

    return NextResponse.json(note, { status: 201 });
  } catch (error) {
    console.error("[NOTE_DUPLICATE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
