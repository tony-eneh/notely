import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { FOLDER_COLORS, isFolderIcon } from "@/lib/folder-colors";

type Params = { params: Promise<{ id: string }> };

// PATCH /api/folders/[id] - Rename, recolour or re-parent a collection
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const folder = await db.folder.findFirst({
      where: { id, userId },
      include: { _count: { select: { children: true } } },
    });
    if (!folder) {
      return NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const data: {
      name?: string;
      color?: string | null;
      icon?: string | null;
      parentId?: string | null;
    } = {};

    if (body.icon !== undefined) {
      if (body.icon !== null && !isFolderIcon(body.icon)) {
        return NextResponse.json({ error: "Unknown icon" }, { status: 400 });
      }
      data.icon = body.icon === "folder" ? null : body.icon;
    }

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return NextResponse.json({ error: "Name is required" }, { status: 400 });
      }
      if (name.length > 60) {
        return NextResponse.json(
          { error: "Name must be 60 characters or fewer" },
          { status: 400 }
        );
      }
      data.name = name;
    }

    if (body.color !== undefined) {
      if (body.color !== null && !FOLDER_COLORS.includes(body.color)) {
        return NextResponse.json({ error: "Unknown colour" }, { status: 400 });
      }
      data.color = body.color;
    }

    if (body.parentId !== undefined) {
      const parentId = typeof body.parentId === "string" && body.parentId ? body.parentId : null;
      if (parentId) {
        if (parentId === id) {
          return NextResponse.json(
            { error: "A collection can't be inside itself" },
            { status: 400 }
          );
        }
        // Collections nest one level deep, so a collection with children
        // can't move under another, and the new parent must be top-level.
        if (folder._count.children > 0) {
          return NextResponse.json(
            { error: "Move or delete this collection's sub-collections first" },
            { status: 400 }
          );
        }
        const parent = await db.folder.findFirst({
          where: { id: parentId, userId },
          select: { parentId: true },
        });
        if (!parent) {
          return NextResponse.json({ error: "Parent collection not found" }, { status: 404 });
        }
        if (parent.parentId) {
          return NextResponse.json(
            { error: "Collections can only be nested one level deep" },
            { status: 400 }
          );
        }
      }
      data.parentId = parentId;
    }

    const updated = await db.folder.update({ where: { id }, data });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("[FOLDER_PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/folders/[id]?moveNotesTo=<folderId> - Delete a collection.
// Its notes move to moveNotesTo, or out of any collection when omitted; its
// sub-collections become top-level (the parent FK is ON DELETE SET NULL).
export async function DELETE(request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const folder = await db.folder.findFirst({ where: { id, userId }, select: { id: true } });
    if (!folder) {
      return NextResponse.json({ error: "Collection not found" }, { status: 404 });
    }

    const moveNotesTo = new URL(request.url).searchParams.get("moveNotesTo");
    if (moveNotesTo) {
      if (moveNotesTo === id) {
        return NextResponse.json({ error: "Pick a different collection" }, { status: 400 });
      }
      const target = await db.folder.findFirst({
        where: { id: moveNotesTo, userId },
        select: { id: true },
      });
      if (!target) {
        return NextResponse.json({ error: "Target collection not found" }, { status: 404 });
      }
    }

    await db.$transaction([
      db.note.updateMany({
        where: { folderId: id, userId },
        data: { folderId: moveNotesTo || null },
      }),
      db.folder.delete({ where: { id } }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[FOLDER_DELETE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
