import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { FOLDER_COLORS } from "@/lib/folder-colors";
import { normalizeTagNames } from "@/lib/tags";

type Params = { params: Promise<{ id: string }> };

// PATCH /api/tags/[id] - Rename or recolour one of the user's tags
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const data: { name?: string; color?: string } = {};

    if (body.name !== undefined) {
      const [name] = normalizeTagNames([body.name]) ?? [];
      if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
      data.name = name;
    }
    if (body.color !== undefined) {
      if (!FOLDER_COLORS.includes(body.color)) {
        return NextResponse.json({ error: "Unknown colour" }, { status: 400 });
      }
      data.color = body.color;
    }

    const { count } = await db.tag.updateMany({ where: { id, userId }, data });
    if (count === 0) {
      return NextResponse.json({ error: "Tag not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "You already have a tag with that name" }, { status: 409 });
    }
    console.error("[TAG_PATCH]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/tags/[id] - Remove a tag from every note and delete it
export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    // The implicit note-tag join rows cascade with the tag.
    const { count } = await db.tag.deleteMany({ where: { id, userId } });
    if (count === 0) {
      return NextResponse.json({ error: "Tag not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[TAG_DELETE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
