// One-time migration: copy voice notes from Vercel Blob to the private R2
// bucket and point notes at the /api/audio/<key> route.
//
// Dry run (default):  node --env-file=.env.production.local scripts/migrate-audio-to-r2.mjs
// Apply changes:      node --env-file=.env.production.local scripts/migrate-audio-to-r2.mjs --apply
//
// Needs DATABASE_URL and R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET.
// Safe to re-run: already-migrated notes no longer match the Blob URL filter.

import { PrismaClient } from "@prisma/client";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const apply = process.argv.includes("--apply");

for (const name of ["DATABASE_URL", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set`);
    process.exit(1);
  }
}

const db = new PrismaClient();
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const notes = await db.note.findMany({
  where: { audioUrl: { contains: ".blob.vercel-storage.com/" } },
  select: { id: true, userId: true, audioUrl: true },
});

console.log(`${notes.length} note(s) with Vercel Blob audio${apply ? "" : " (dry run, pass --apply to migrate)"}`);

let migrated = 0;
let failed = 0;

for (const note of notes) {
  const key = decodeURIComponent(new URL(note.audioUrl).pathname.slice(1));

  if (!key.startsWith(`voice-notes/${note.userId}/`)) {
    console.warn(`  skip ${note.id}: key ${key} is not under this note's user`);
    failed++;
    continue;
  }

  if (!apply) {
    console.log(`  ${note.id}: ${key}`);
    continue;
  }

  try {
    const response = await fetch(note.audioUrl);
    if (!response.ok) {
      throw new Error(`download failed with ${response.status}`);
    }
    const body = new Uint8Array(await response.arrayBuffer());

    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: response.headers.get("content-type") ?? "application/octet-stream",
      })
    );

    await db.note.update({
      where: { id: note.id },
      data: { audioUrl: `/api/audio/${key}` },
    });

    console.log(`  migrated ${note.id}: ${key} (${body.length} bytes)`);
    migrated++;
  } catch (error) {
    console.error(`  FAILED ${note.id}: ${error.message}`);
    failed++;
  }
}

if (apply) {
  console.log(`done: ${migrated} migrated, ${failed} failed`);
}

await db.$disconnect();
process.exit(failed > 0 ? 1 : 0);
