import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/folders/reorder { ids: string[] } - Sets the order of sibling
// collections (all top-level, or all children of one parent).
export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const ids: unknown = body?.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every((id) => typeof id === "string")) {
      return NextResponse.json({ error: "ids must be a list of collection ids" }, { status: 400 });
    }

    const folders = await db.folder.findMany({
      where: { userId, id: { in: ids as string[] } },
      select: { id: true, parentId: true },
    });
    // All must be the caller's and share a parent, or the order means nothing.
    const parents = new Set(folders.map((f) => f.parentId));
    if (folders.length !== ids.length || parents.size !== 1) {
      return NextResponse.json({ error: "Those collections can't be ordered together" }, { status: 400 });
    }

    await db.$transaction(
      (ids as string[]).map((id, position) =>
        db.folder.update({ where: { id }, data: { position } })
      )
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[FOLDERS_REORDER]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
