import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { extractPlainText } from "@/lib/content";
import { ensureUser } from "@/lib/user";
import { purgeExpiredTrash } from "@/lib/trash";
import { resolveOwnedFolderId } from "@/lib/folders";
import { normalizeTagNames, userTagsConnectOrCreate } from "@/lib/tags";
import { parseNoteFields } from "@/lib/note-input";

// GET /api/notes - Get all notes for the current user
export async function GET(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const folderId = searchParams.get("folderId");
    const filter = searchParams.get("filter");
    const query = searchParams.get("q");
    const tag = searchParams.get("tag");
    const sort = searchParams.get("sort");

    // Build the where clause
    const where: Prisma.NoteWhereInput =
      filter === "trash"
        ? { userId, deletedAt: { not: null } }
        : { userId, deletedAt: null, isArchived: filter === "archive" };

    if (filter === "trash") await purgeExpiredTrash(userId);

    if (filter === "favorites") {
      where.isFavorite = true;
      where.isArchived = false;
    }

    if (folderId) {
      where.folderId = folderId;
    }

    if (tag) {
      where.tags = { some: { userId, name: tag } };
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: "insensitive" } },
        { plainText: { contains: query, mode: "insensitive" } },
      ];
    }

    const notes = await db.note.findMany({
      where,
      // The list only shows a text preview, and the rich-text JSON is the
      // bulk of every row. The editor loads a note's content on its own page.
      omit: { content: true },
      include: {
        folder: true,
        tags: true,
      },
      // Pinned notes first, then the chosen order (default: last edited).
      orderBy: [
        { isPinned: "desc" },
        sort === "created"
          ? { createdAt: "desc" }
          : sort === "title"
            ? { title: "asc" }
            : { updatedAt: "desc" },
      ],
    });

    return NextResponse.json(notes);
  } catch (error) {
    console.error("[NOTES_GET]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// POST /api/notes - Create a new note
export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Ensure user exists in database
    await ensureUser(userId);

    const parsed = parseNoteFields(await request.json().catch(() => null), userId);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const {
      title,
      content,
      folderId,
      tags,
      audioUrl,
      audioSize,
      audioDuration,
      transcriptionStatus,
    } = parsed.fields;

    const tagNames = normalizeTagNames(tags);
    const ownedFolderId = await resolveOwnedFolderId(userId, folderId);
    if (ownedFolderId === false) {
      return NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }

    // Extract plain text from content for search
    const plainText = extractPlainText(content);

    const note = await db.note.create({
      data: {
        title: title || "Untitled",
        content: content as Prisma.InputJsonValue | undefined,
        plainText,
        userId,
        folderId: ownedFolderId ?? null,
        audioUrl,
        audioSize,
        audioDuration,
        transcriptionStatus,
        tags: tagNames?.length
          ? { connectOrCreate: userTagsConnectOrCreate(userId, tagNames) }
          : undefined,
      },
      include: {
        folder: true,
        tags: true,
      },
    });

    return NextResponse.json(note, { status: 201 });
  } catch (error) {
    console.error("[NOTES_POST]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
