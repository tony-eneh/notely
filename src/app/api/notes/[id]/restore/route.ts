import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/notes/[id]/restore - Take a note back out of the Trash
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
    const { count } = await db.note.updateMany({
      where: { id, userId, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (count === 0) {
      return NextResponse.json({ error: "Note not found in the Trash" }, { status: 404 });
    }

    const note = await db.note.findUnique({
      where: { id },
      include: { folder: true, tags: true },
    });
    return NextResponse.json(note);
  } catch (error) {
    console.error("[NOTE_RESTORE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
