import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { db } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

/** 144 random bits, URL-safe: unguessable, and short enough to paste. */
function newToken(): string {
  return randomBytes(18).toString("base64url");
}

// POST /api/notes/[id]/share - Turn on the public read-only link (returns
// the existing token if it is already shared).
export async function POST(_request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const note = await db.note.findFirst({
      where: { id, userId, deletedAt: null },
      select: { shareToken: true },
    });
    if (!note) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const shareToken = note.shareToken ?? newToken();
    if (!note.shareToken) {
      await db.note.update({ where: { id }, data: { shareToken } });
    }
    return NextResponse.json({ shareToken });
  } catch (error) {
    console.error("[NOTE_SHARE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/notes/[id]/share - Revoke the link. Sharing again later makes
// a new token, so an old link stays dead.
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const { count } = await db.note.updateMany({
      where: { id, userId },
      data: { shareToken: null },
    });
    if (count === 0) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }
    return NextResponse.json({ shareToken: null });
  } catch (error) {
    console.error("[NOTE_UNSHARE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
