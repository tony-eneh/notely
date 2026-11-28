import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AUDIO_ROUTE_PREFIX, IMAGE_ROUTE_PREFIX, deleteObject, listObjects } from "@/lib/storage";

export const maxDuration = 60;

// Files younger than this may be an upload whose note hasn't saved yet.
const GRACE_MS = 24 * 60 * 60 * 1000;
// Per run, to stay inside the time limit; the next run continues.
const MAX_CHECKS = 400;

/**
 * Is this R2 key still used anywhere? Checks note content (image and
 * audio blocks), the legacy single-recording field, and saved versions,
 * so restoring an old version never finds its pictures gone.
 */
async function inUse(key: string, appPath: string): Promise<boolean> {
  const pattern = `%${appPath}%`;
  const [hit] = await db.$queryRaw<{ found: number }[]>`
    SELECT 1 AS found WHERE
      EXISTS (SELECT 1 FROM "Note" WHERE content::text LIKE ${pattern} OR "audioUrl" LIKE ${pattern}
              OR "audioUrl" LIKE ${`%${key}%`})
      OR EXISTS (SELECT 1 FROM "NoteVersion" WHERE content::text LIKE ${pattern})`;
  return Boolean(hit);
}

// GET /api/cron/sweep-files - Deletes uploaded images and recordings that
// no note or version refers to any more (removed while editing). For a
// scheduler, daily is plenty, with Authorization: Bearer <CRON_SECRET>.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const cutoff = Date.now() - GRACE_MS;
    let checked = 0;
    let deleted = 0;

    for (const { prefix, route } of [
      { prefix: "images/", route: IMAGE_ROUTE_PREFIX },
      { prefix: "voice-notes/", route: AUDIO_ROUTE_PREFIX },
    ]) {
      let token: string | undefined;
      do {
        const page = await listObjects(prefix, token);
        for (const object of page.objects) {
          if (checked >= MAX_CHECKS) break;
          if (object.modified.getTime() > cutoff) continue;
          checked++;
          if (!(await inUse(object.key, `${route}${object.key}`))) {
            await deleteObject(object.key);
            deleted++;
          }
        }
        token = checked >= MAX_CHECKS ? undefined : page.next;
      } while (token);
    }

    return NextResponse.json({ checked, deleted });
  } catch (error) {
    console.error("[CRON_SWEEP_FILES]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
