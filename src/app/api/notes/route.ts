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
import { isClientNoteId } from "@/lib/ids";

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

    // Optional paging (the list view uses it; other callers get everything):
    // ?limit=N returns at most N notes and, when there are more, the id to
    // continue from in the X-Next-Cursor header (?cursor=<id>).
    const limitParam = Number(searchParams.get("limit"));
    const limit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : undefined;
    const cursor = searchParams.get("cursor");

    const rows = await db.note.findMany({
      where,
      ...(limit ? { take: limit + 1 } : {}),
      ...(limit && cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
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
        // A unique tiebreaker keeps pages stable.
        { id: "asc" },
      ],
    });

    const hasMore = limit !== undefined && rows.length > limit;
    const notes = hasMore ? rows.slice(0, limit) : rows;
    const headers: Record<string, string> = {};
    if (hasMore) {
      headers["X-Next-Cursor"] = notes[notes.length - 1].id;
      // The page header shows the full count, not just the first page.
      if (!cursor) headers["X-Total-Count"] = String(await db.note.count({ where }));
    }
    return NextResponse.json(notes, { headers });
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

    const body = await request.json().catch(() => null);
    const parsed = parseNoteFields(body, userId);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    // The editor makes the id itself so a note created offline is the same
    // note its queued edits point at. A replayed create (the service worker
    // retrying) gets the existing note back instead of a duplicate.
    const clientId = isClientNoteId(body?.id) ? body.id : undefined;
    if (clientId) {
      const existing = await db.note.findUnique({
        where: { id: clientId },
        include: { folder: true, tags: true },
      });
      if (existing) {
        return existing.userId === userId
          ? NextResponse.json(existing, { status: 200 })
          : NextResponse.json({ error: "That id is taken" }, { status: 409 });
      }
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
        ...(clientId ? { id: clientId } : {}),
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
