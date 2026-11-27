import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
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
