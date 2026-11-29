import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/notes/[id]/backlinks - The user's other notes that link to this
// one (a link node with url /notes/<id>, as the [[ picker inserts).
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    // cuids are [a-z0-9]; anything else can't be a note id and must not
    // reach the LIKE pattern.
    if (!/^[a-z0-9]+$/i.test(id)) return NextResponse.json([]);

    // Matching the closing quote keeps /notes/abc from matching /notes/abcd.
    const pattern = `%"/notes/${id}"%`;
    const notes = await db.$queryRaw<{ id: string; title: string; updatedAt: Date }[]>`
      SELECT id, title, "updatedAt" FROM "Note"
      WHERE "userId" = ${userId}
        AND "deletedAt" IS NULL
        AND id <> ${id}
        AND content::text LIKE ${pattern}
      ORDER BY "updatedAt" DESC
      LIMIT 50`;

    return NextResponse.json(notes);
  } catch (error) {
    console.error("[NOTE_BACKLINKS]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
