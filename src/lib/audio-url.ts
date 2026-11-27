// Voice notes recorded before the move to R2 have Vercel Blob URLs stored on
// the note. The files were copied to R2 under the same path, so map those
// URLs onto the authenticated /api/audio/<key> route.
const LEGACY_BLOB_AUDIO = /^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\/(voice-notes\/.+)$/;

export function resolveAudioUrl(url: string): string {
  const match = url.match(LEGACY_BLOB_AUDIO);
  return match ? `/api/audio/${decodeURIComponent(match[1])}` : url;
}
