import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveOwnedFolderId } from "@/lib/folders";
import { normalizeTagNames, userTagsConnectOrCreate } from "@/lib/tags";

const MAX_IDS = 500;

type Action =
  | { action: "move"; folderId: string | null }
  | { action: "archive" | "unarchive" | "favorite" | "unfavorite" | "trash" | "restore" }
  | { action: "tag"; tag: string };

// POST /api/notes/bulk - Apply one action to many of the user's notes.
// Body: { ids: string[], action, folderId? | tag? }
export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const ids: unknown = body?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.length > MAX_IDS ||
      !ids.every((id) => typeof id === "string")
    ) {
      return NextResponse.json(
        { error: `ids must be 1 to ${MAX_IDS} note ids` },
        { status: 400 }
      );
    }
    const op = body as Action;
    // Every write is scoped to the caller, so foreign ids are simply skipped.
    const where = { userId, id: { in: ids as string[] } };

    let count = 0;
    switch (op.action) {
      case "move": {
        const folderId = await resolveOwnedFolderId(userId, op.folderId);
        if (folderId === false || folderId === undefined) {
          return NextResponse.json({ error: "Collection not found" }, { status: 404 });
        }
        ({ count } = await db.note.updateMany({ where, data: { folderId } }));
        break;
      }
      case "archive":
      case "unarchive":
        ({ count } = await db.note.updateMany({
          where,
          data: { isArchived: op.action === "archive" },
        }));
        break;
      case "favorite":
      case "unfavorite":
        ({ count } = await db.note.updateMany({
          where,
          data: { isFavorite: op.action === "favorite" },
        }));
        break;
      case "trash":
        ({ count } = await db.note.updateMany({
          where: { ...where, deletedAt: null },
          data: { deletedAt: new Date() },
        }));
        break;
      case "restore":
        ({ count } = await db.note.updateMany({
          where: { ...where, deletedAt: { not: null } },
          data: { deletedAt: null },
        }));
        break;
      case "tag": {
        const [name] = normalizeTagNames([op.tag]) ?? [];
        if (!name) {
          return NextResponse.json({ error: "Tag is required" }, { status: 400 });
        }
        const owned = await db.note.findMany({ where, select: { id: true } });
        // connectOrCreate per note; the first one creates the tag if needed.
        for (const { id } of owned) {
          await db.note.update({
            where: { id },
            data: { tags: { connectOrCreate: userTagsConnectOrCreate(userId, [name]) } },
          });
        }
        count = owned.length;
        break;
      }
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }

    return NextResponse.json({ count });
  } catch (error) {
    console.error("[NOTES_BULK]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
