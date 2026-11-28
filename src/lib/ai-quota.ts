import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ensureUser } from "@/lib/user";

export type AiUsageKind = "text" | "transcribe";

// Per user per UTC day. Generous for real use, but caps what one account can
// spend on the OpenAI bill. Override with env vars without a deploy.
const DEFAULT_LIMITS: Record<AiUsageKind, number> = {
  text: 200,
  transcribe: 30,
};

function limitFor(kind: AiUsageKind): number {
  const raw =
    kind === "text" ? process.env.AI_DAILY_LIMIT : process.env.AI_TRANSCRIBE_DAILY_LIMIT;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_LIMITS[kind];
}

function utcDay(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function increment(userId: string, kind: AiUsageKind, day: Date) {
  return db.aiUsage.upsert({
    where: { userId_day_kind: { userId, day, kind } },
    create: { userId, day, kind, count: 1 },
    update: { count: { increment: 1 } },
    select: { count: true },
  });
}

/**
 * Counts one AI call against the user's daily quota. Returns a 429 response
 * to send back when the quota is used up, or null to go ahead.
 *
 * The increment is atomic in Postgres, so parallel requests (and separate
 * serverless instances) cannot slip past the limit together.
 */
export async function consumeAiQuota(
  userId: string,
  kind: AiUsageKind
): Promise<NextResponse | null> {
  const day = utcDay();
  let count: number;

  try {
    ({ count } = await increment(userId, kind, day));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        // No User row yet (the Clerk webhook has not landed): create it.
        await ensureUser(userId);
        ({ count } = await increment(userId, kind, day));
      } else if (error.code === "P2002") {
        // Two first-of-the-day requests raced on the create; the row exists now.
        ({ count } = await increment(userId, kind, day));
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }

  const limit = limitFor(kind);
  if (count <= limit) return null;

  return NextResponse.json(
    {
      error:
        kind === "transcribe"
          ? `You've reached today's limit of ${limit} voice transcriptions. It resets at midnight UTC.`
          : `You've reached today's limit of ${limit} AI requests. It resets at midnight UTC.`,
      code: "daily_limit",
    },
    { status: 429 }
  );
}
