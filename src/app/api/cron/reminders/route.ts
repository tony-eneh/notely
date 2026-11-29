import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pushToUser } from "@/lib/push";

export const maxDuration = 60;

// GET /api/cron/reminders - Sends a push notification for every reminder
// that has come due, then marks it delivered. Vercel Cron calls it daily
// (vercel.json; a more frequent scheduler would make pushes timelier) with
// Authorization: Bearer <CRON_SECRET>. Vercel Cron sends that header itself
// when CRON_SECRET is set in the project.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const due = await db.note.findMany({
      where: { remindAt: { lte: new Date() }, reminderSentAt: null, deletedAt: null },
      select: { id: true, userId: true, title: true },
      orderBy: { remindAt: "asc" },
      take: 500,
    });

    let sent = 0;
    for (const note of due) {
      // Mark first, so an overlapping run can't notify twice.
      const { count } = await db.note.updateMany({
        where: { id: note.id, reminderSentAt: null },
        data: { reminderSentAt: new Date() },
      });
      if (!count) continue;
      sent += await pushToUser(note.userId, {
        title: "Reminder",
        message: note.title || "Untitled",
        url: `/notes/${note.id}`,
      });
    }

    return NextResponse.json({ due: due.length, delivered: sent });
  } catch (error) {
    console.error("[CRON_REMINDERS]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
