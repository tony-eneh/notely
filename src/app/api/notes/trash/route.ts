import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hardDeleteNotes } from "@/lib/trash";

// DELETE /api/notes/trash - Empty the Trash (deletes those notes for good)
export async function DELETE() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const trashed = await db.note.findMany({
      where: { userId, deletedAt: { not: null } },
      select: { id: true, audioUrl: true, content: true },
    });
    await hardDeleteNotes(userId, trashed);

    return NextResponse.json({ deleted: trashed.length });
  } catch (error) {
    console.error("[TRASH_EMPTY]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
