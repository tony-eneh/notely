import { AUDIO_ROUTE_PREFIX, audioKeyForUser } from "@/lib/storage";
import { resolveAudioUrl } from "@/lib/audio-url";

const MAX_TITLE = 300;
const MAX_SUMMARY = 5_000;
// Plate JSON for a long note is well under this; it stops a client from
// storing arbitrarily large blobs in a row.
const MAX_CONTENT_BYTES = 1_000_000;
const TRANSCRIPTION_STATUSES = ["none", "processing", "completed", "failed"] as const;

/** Validated note fields. A key is present only if the client sent it. */
export interface NoteFields {
  title?: string;
  content?: unknown[];
  /** Raw: ownership is checked separately by resolveOwnedFolderId. */
  folderId?: unknown;
  /** Raw: cleaned by normalizeTagNames. */
  tags?: unknown;
  isFavorite?: boolean;
  isArchived?: boolean;
  isPinned?: boolean;
  summary?: string | null;
  audioUrl?: string | null;
  audioSize?: number | null;
  audioDuration?: number | null;
  transcriptionStatus?: (typeof TRANSCRIPTION_STATUSES)[number];
  remindAt?: Date | null;
}

type Result = { ok: true; fields: NoteFields } | { ok: false; error: string };

function optionalNumber(value: unknown, max: number): number | null | undefined | false {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max
    ? value
    : false;
}

/**
 * Checks a note create/update body field by field, instead of passing
 * whatever arrives straight to Prisma (where a wrong type is a 500 and an
 * unexpected value is stored as is).
 */
export function parseNoteFields(
  body: unknown,
  userId: string,
  /** The note's stored audioUrl on update: sending it back unchanged is always fine. */
  existingAudioUrl?: string | null
): Result {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Expected a JSON object" };
  }
  const b = body as Record<string, unknown>;
  const fields: NoteFields = {};
  const fail = (error: string): Result => ({ ok: false, error });

  if (b.title !== undefined) {
    if (typeof b.title !== "string") return fail("title must be a string");
    if (b.title.length > MAX_TITLE) return fail(`title must be at most ${MAX_TITLE} characters`);
    fields.title = b.title;
  }

  if (b.content !== undefined) {
    if (!Array.isArray(b.content)) return fail("content must be an array of blocks");
    if (JSON.stringify(b.content).length > MAX_CONTENT_BYTES) return fail("Note is too large");
    fields.content = b.content;
  }

  if (b.folderId !== undefined) fields.folderId = b.folderId;
  if (b.tags !== undefined) fields.tags = b.tags;

  for (const key of ["isFavorite", "isArchived", "isPinned"] as const) {
    if (b[key] !== undefined) {
      if (typeof b[key] !== "boolean") return fail(`${key} must be true or false`);
      fields[key] = b[key] as boolean;
    }
  }

  if (b.summary !== undefined) {
    if (b.summary !== null && typeof b.summary !== "string") return fail("summary must be a string");
    if (typeof b.summary === "string" && b.summary.length > MAX_SUMMARY) return fail("summary is too long");
    fields.summary = b.summary as string | null;
  }

  if (b.audioUrl !== undefined) {
    if (b.audioUrl === null || b.audioUrl === "") {
      fields.audioUrl = null;
    } else if (
      existingAudioUrl &&
      (b.audioUrl === existingAudioUrl || b.audioUrl === resolveAudioUrl(existingAudioUrl))
    ) {
      // Unchanged (the editor rewrites legacy Blob URLs to the app route).
      fields.audioUrl = b.audioUrl as string;
    } else {
      // Only the caller's own uploads, stored in the canonical app-route form.
      // Anything else (an external URL, someone else's key) is refused.
      const key = typeof b.audioUrl === "string" ? audioKeyForUser(b.audioUrl, userId) : null;
      if (!key) return fail("audioUrl must be one of your own voice notes");
      fields.audioUrl = `${AUDIO_ROUTE_PREFIX}${key}`;
    }
  }

  const audioSize = optionalNumber(b.audioSize, 50 * 1024 * 1024);
  if (audioSize === false) return fail("audioSize is invalid");
  if (audioSize !== undefined) fields.audioSize = audioSize === null ? null : Math.round(audioSize);

  const audioDuration = optionalNumber(b.audioDuration, 24 * 60 * 60);
  if (audioDuration === false) return fail("audioDuration is invalid");
  if (audioDuration !== undefined) fields.audioDuration = audioDuration;

  if (b.transcriptionStatus !== undefined) {
    const status = b.transcriptionStatus;
    if (!TRANSCRIPTION_STATUSES.includes(status as (typeof TRANSCRIPTION_STATUSES)[number])) {
      return fail("transcriptionStatus is invalid");
    }
    fields.transcriptionStatus = status as (typeof TRANSCRIPTION_STATUSES)[number];
  }

  if (b.remindAt !== undefined) {
    if (b.remindAt === null) {
      fields.remindAt = null;
    } else {
      const date = typeof b.remindAt === "string" ? new Date(b.remindAt) : null;
      if (!date || Number.isNaN(date.getTime())) return fail("remindAt must be a date");
      fields.remindAt = date;
    }
  }

  return { ok: true, fields };
}
