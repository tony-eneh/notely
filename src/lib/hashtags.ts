// "#idea" written in a note's text becomes a tag on the note.
//
// Only finished hashtags count (followed by a space or punctuation), so
// "#ide" while typing "#idea" never becomes a tag. A tag must start with a
// letter, which leaves "#1", "C#" and "#" alone.
const HASHTAG = /(?:^|[\s(])#([\p{L}][\p{L}\p{N}_-]{0,39})(?=[\s.,;:!?)\]])/gu;

export function finishedHashtags(text: string): Set<string> {
  const tags = new Set<string>();
  for (const match of text.matchAll(HASHTAG)) tags.add(match[1].toLowerCase());
  return tags;
}

/** Hashtags in `next` that weren't in `previous`: the ones just written. */
export function newHashtags(previous: string, next: string): string[] {
  const before = finishedHashtags(previous);
  return [...finishedHashtags(next)].filter((tag) => !before.has(tag));
}
