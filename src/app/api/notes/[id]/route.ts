import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractPlainText } from "@/lib/content";
import { resolveOwnedFolderId } from "@/lib/folders";
import { normalizeTagNames, userTagsConnectOrCreate } from "@/lib/tags";
import { parseNoteFields } from "@/lib/note-input";
import { Prisma } from "@prisma/client";
import { audioKeyForUser, deleteNoteAudio } from "@/lib/storage";
import { hardDeleteNotes } from "@/lib/trash";
import { snapshotBeforeChange } from "@/lib/versions";

// GET /api/notes/[id] - Get a specific note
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

    const note = await db.note.findUnique({
      where: {
        id,
        userId,
      },
      include: {
        folder: true,
        tags: true,
      },
    });

    if (!note) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    return NextResponse.json(note);
  } catch (error) {
    console.error("[NOTE_GET]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// PATCH /api/notes/[id] - Update a note
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);

    // Check if note exists and belongs to user
    const existingNote = await db.note.findUnique({
      where: { id, userId },
    });

    if (!existingNote) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const parsed = parseNoteFields(body, userId, existingNote.audioUrl);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const {
      title,
      content,
      folderId,
      isFavorite,
      isArchived,
      isPinned,
      summary,
      tags,
      audioUrl,
      audioSize,
      audioDuration,
      transcriptionStatus,
      remindAt,
    } = parsed.fields;

    const tagNames = normalizeTagNames(tags);
    const ownedFolderId = await resolveOwnedFolderId(userId, folderId);
    if (ownedFolderId === false) {
      return NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }

    // Keep the state this save replaces in the version history (throttled;
    // ?snapshot=1, sent when restoring a version, always keeps it). An empty
    // note has nothing worth keeping.
    const contentChanged =
      content !== undefined && JSON.stringify(content) !== JSON.stringify(existingNote.content);
    const titleChanged = title !== undefined && title !== existingNote.title;
    const hasHistory = Boolean(existingNote.plainText?.trim()) || existingNote.title !== "Untitled";
    if ((contentChanged || titleChanged) && hasHistory) {
      const force = new URL(request.url).searchParams.get("snapshot") === "1";
      // Never fail the save because the history write failed.
      await snapshotBeforeChange(existingNote, force).catch((error) =>
        console.error("[NOTE_PATCH] version snapshot failed", error)
      );
    }

    // Extract plain text from content for search
    const plainText = content ? extractPlainText(content) : existingNote.plainText;

    const note = await db.note.update({
      where: { id },
      data: {
        title,
        content: content as Prisma.InputJsonValue | undefined,
        plainText,
        folderId: ownedFolderId,
        isFavorite,
        isArchived,
        isPinned,
        summary,
        audioUrl,
        audioSize,
        audioDuration,
        transcriptionStatus,
        // A new or cleared reminder hasn't been delivered yet.
        ...(remindAt !== undefined ? { remindAt, reminderSentAt: null } : {}),
        tags: tagNames
          ? {
              set: [], // Replace the note's tags with exactly this list
              connectOrCreate: userTagsConnectOrCreate(userId, tagNames),
            }
          : undefined,
      },
      include: {
        folder: true,
        tags: true,
      },
    });

    // A new recording replaced the old one: the old file is unreachable now.
    if (
      audioUrl !== undefined &&
      audioKeyForUser(existingNote.audioUrl, userId) !== audioKeyForUser(audioUrl, userId)
    ) {
      await deleteNoteAudio(existingNote.audioUrl, userId);
    }

    return NextResponse.json(note);
  } catch (error) {
    console.error("[NOTE_PATCH]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// DELETE /api/notes/[id] - Delete a note
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Check if note exists and belongs to user
    const existingNote = await db.note.findUnique({
      where: { id, userId },
    });

    if (!existingNote) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    // Deleting moves a note to the Trash; ?permanent=1 (Delete forever, or
    // a note already in the Trash) removes it and its recording for good.
    const permanent =
      new URL(request.url).searchParams.get("permanent") === "1" || existingNote.deletedAt !== null;

    if (permanent) {
      await hardDeleteNotes(userId, [existingNote]);
      return NextResponse.json({ success: true, permanent: true });
    }

    await db.note.update({ where: { id }, data: { deletedAt: new Date() } });
    return NextResponse.json({ success: true, trashed: true });
  } catch (error) {
    console.error("[NOTE_DELETE]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
