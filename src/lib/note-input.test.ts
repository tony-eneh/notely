import { describe, expect, it } from "vitest";
import { parseNoteFields } from "./note-input";

const USER = "user_abc";
const OWN_AUDIO = `/api/audio/voice-notes/${USER}/1-x.webm`;

describe("parseNoteFields", () => {
  it("passes through only the fields that were sent", () => {
    const result = parseNoteFields({ title: "Hi", isFavorite: true }, USER);
    expect(result).toEqual({ ok: true, fields: { title: "Hi", isFavorite: true } });
  });

  it("rejects non-objects and wrong types", () => {
    expect(parseNoteFields(null, USER).ok).toBe(false);
    expect(parseNoteFields([], USER).ok).toBe(false);
    expect(parseNoteFields({ title: 5 }, USER).ok).toBe(false);
    expect(parseNoteFields({ content: "text" }, USER).ok).toBe(false);
    expect(parseNoteFields({ isArchived: "yes" }, USER).ok).toBe(false);
    expect(parseNoteFields({ transcriptionStatus: "done" }, USER).ok).toBe(false);
    expect(parseNoteFields({ audioDuration: -1 }, USER).ok).toBe(false);
  });

  it("caps the title length", () => {
    expect(parseNoteFields({ title: "x".repeat(300) }, USER).ok).toBe(true);
    expect(parseNoteFields({ title: "x".repeat(301) }, USER).ok).toBe(false);
  });

  it("accepts the user's own audio and clears it with null or empty", () => {
    expect(parseNoteFields({ audioUrl: OWN_AUDIO }, USER)).toEqual({
      ok: true,
      fields: { audioUrl: OWN_AUDIO },
    });
    expect(parseNoteFields({ audioUrl: "" }, USER)).toEqual({ ok: true, fields: { audioUrl: null } });
  });

  it("refuses external URLs and other users' audio", () => {
    expect(parseNoteFields({ audioUrl: "https://evil.example/a.mp3" }, USER).ok).toBe(false);
    expect(
      parseNoteFields({ audioUrl: "/api/audio/voice-notes/user_other/1.webm" }, USER).ok
    ).toBe(false);
    expect(
      parseNoteFields({ audioUrl: `/api/audio/voice-notes/${USER}/../user_other/1.webm` }, USER).ok
    ).toBe(false);
  });

  it("always accepts the note's existing audioUrl back unchanged", () => {
    const legacy = "https://legacy.example/odd-format.webm";
    expect(parseNoteFields({ audioUrl: legacy }, USER, legacy).ok).toBe(true);
  });

  it("maps legacy Blob URLs of the user's own files onto the audio route", () => {
    const blob = `https://abc.public.blob.vercel-storage.com/voice-notes/${USER}/1-x.webm`;
    expect(parseNoteFields({ audioUrl: blob }, USER)).toEqual({
      ok: true,
      fields: { audioUrl: OWN_AUDIO },
    });
  });
});
