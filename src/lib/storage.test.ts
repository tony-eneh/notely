import { describe, expect, it } from "vitest";
import { audioKeyForUser } from "./storage";

const USER = "user_abc";

describe("audioKeyForUser", () => {
  it("returns the key for the user's own voice note", () => {
    expect(audioKeyForUser(`/api/audio/voice-notes/${USER}/1-x.webm`, USER)).toBe(
      `voice-notes/${USER}/1-x.webm`
    );
  });

  it("never returns a key outside the user's prefix", () => {
    expect(audioKeyForUser("/api/audio/voice-notes/user_other/1.webm", USER)).toBeNull();
    expect(audioKeyForUser(`/api/audio/voice-notes/${USER}/../user_other/1.webm`, USER)).toBeNull();
    expect(audioKeyForUser("https://example.com/a.webm", USER)).toBeNull();
    expect(audioKeyForUser("", USER)).toBeNull();
    expect(audioKeyForUser(null, USER)).toBeNull();
  });

  it("does not throw on malformed percent-encoding", () => {
    expect(audioKeyForUser(`/api/audio/voice-notes/${USER}/%E0%A4%A.webm`, USER)).toBeNull();
  });
});
