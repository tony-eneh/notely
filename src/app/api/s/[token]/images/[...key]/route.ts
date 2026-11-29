import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { IMAGE_ROUTE_PREFIX, getSignedObjectUrl, imagePrefix } from "@/lib/storage";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

// GET /api/s/<token>/images/<key> - An image on a note shared by link.
// Public, but only for a key that the shared note's own content shows, so
// a share link can't be used to read any other file.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; key: string[] }> }
) {
  try {
    const { token, key: parts } = await params;
    const key = parts.join("/");
    if (!TOKEN_PATTERN.test(token) || key.includes("..")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const note = await db.note.findFirst({
      where: { shareToken: token, deletedAt: null },
      select: { userId: true, content: true },
    });
    const path = `${IMAGE_ROUTE_PREFIX}${key}`;
    if (
      !note ||
      !key.startsWith(imagePrefix(note.userId)) ||
      !JSON.stringify(note.content ?? []).includes(JSON.stringify(path))
    ) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.redirect(await getSignedObjectUrl(key), {
      status: 302,
      headers: { "Cache-Control": "public, max-age=600" },
    });
  } catch (error) {
    console.error("[SHARED_IMAGE]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
