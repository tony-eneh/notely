import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/reminders - The user's reminders that have come due and not been
// shown yet (the open app shows them).
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const due = await db.note.findMany({
    where: { userId, deletedAt: null, reminderSentAt: null, remindAt: { lte: new Date() } },
    select: { id: true, title: true, remindAt: true },
    orderBy: { remindAt: "asc" },
    take: 20,
  });
  return NextResponse.json(due);
}

// POST /api/reminders { ids } - Marks those reminders as shown.
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? body.ids.filter((id: unknown) => typeof id === "string").slice(0, 50) : [];
  if (!ids.length) return NextResponse.json({ count: 0 });

  const { count } = await db.note.updateMany({
    where: { userId, id: { in: ids }, reminderSentAt: null },
    data: { reminderSentAt: new Date() },
  });
  return NextResponse.json({ count });
}
