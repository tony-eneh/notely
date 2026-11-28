import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { resolveAudioUrl } from "@/lib/audio-url";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// Voice notes live in a private Cloudflare R2 bucket. Notes store a stable
// app path (/api/audio/<key>); that route checks ownership and redirects to a
// short-lived signed URL.

const SIGNED_URL_TTL_SECONDS = 60 * 60;
export const AUDIO_ROUTE_PREFIX = "/api/audio/";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  return value;
}

let client: S3Client | undefined;

function getClient(): S3Client {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${requireEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
    },
  });
  return client;
}

export function voiceNotePrefix(userId: string): string {
  return `voice-notes/${userId}/`;
}

// Images in notes follow the same pattern: private objects, served through
// an owner-checked app route that redirects to a short-lived signed URL.
export const IMAGE_ROUTE_PREFIX = "/api/images/";

export function imagePrefix(userId: string): string {
  return `images/${userId}/`;
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: requireEnv("R2_BUCKET"),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
}

export async function deleteObject(key: string): Promise<void> {
  await getClient().send(
    new DeleteObjectCommand({ Bucket: requireEnv("R2_BUCKET"), Key: key })
  );
}

/** Lists objects under a prefix with their age, a page at a time. */
export async function listObjects(
  prefix: string,
  continuationToken?: string
): Promise<{ objects: { key: string; modified: Date }[]; next?: string }> {
  const page = await getClient().send(
    new ListObjectsV2Command({
      Bucket: requireEnv("R2_BUCKET"),
      Prefix: prefix,
      ContinuationToken: continuationToken,
      MaxKeys: 1000,
    })
  );
  return {
    objects: (page.Contents ?? []).flatMap((o) =>
      o.Key ? [{ key: o.Key, modified: o.LastModified ?? new Date() }] : []
    ),
    next: page.IsTruncated ? page.NextContinuationToken : undefined,
  };
}

/** Deletes every object under a prefix (e.g. all of one user's voice notes). */
export async function deletePrefix(prefix: string): Promise<number> {
  const bucket = requireEnv("R2_BUCKET");
  let deleted = 0;
  let token: string | undefined;

  do {
    const page = await getClient().send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token })
    );
    const keys = (page.Contents ?? []).flatMap((o) => (o.Key ? [{ Key: o.Key }] : []));
    if (keys.length) {
      await getClient().send(
        new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys, Quiet: true } })
      );
      deleted += keys.length;
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);

  return deleted;
}

/**
 * The R2 key behind a note's stored audio URL, if it is one of this user's
 * voice notes. Anything else (empty, foreign, malformed) gives null, so
 * cleanup can never touch another user's files.
 */
export function audioKeyForUser(audioUrl: string | null | undefined, userId: string): string | null {
  if (!audioUrl) return null;
  const path = resolveAudioUrl(audioUrl);
  if (!path.startsWith(AUDIO_ROUTE_PREFIX)) return null;
  let key: string;
  try {
    key = decodeURIComponent(path.slice(AUDIO_ROUTE_PREFIX.length));
  } catch {
    return null;
  }
  return key.startsWith(voiceNotePrefix(userId)) && !key.includes("..") ? key : null;
}

/** Best-effort delete of a note's recording; a failure only leaves an orphan. */
export async function deleteNoteAudio(audioUrl: string | null | undefined, userId: string): Promise<void> {
  const key = audioKeyForUser(audioUrl, userId);
  if (!key) return;
  try {
    await deleteObject(key);
  } catch (error) {
    console.error("[STORAGE_DELETE]", key, error);
  }
}

export function getSignedObjectUrl(key: string, options: { download?: boolean } = {}): Promise<string> {
  const filename = key.split("/").pop();
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: requireEnv("R2_BUCKET"),
      Key: key,
      ResponseContentDisposition: options.download ? `attachment; filename="${filename}"` : undefined,
    }),
    { expiresIn: SIGNED_URL_TTL_SECONDS }
  );
}
