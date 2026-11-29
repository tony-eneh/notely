// Client-made note ids, so a note created offline already has the id its
// queued edits refer to. Same shape as Prisma's cuid() ("c" + base36), long
// enough (24 random base36 chars, ~124 bits) that collisions don't happen.

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

export function newNoteId(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `c${Array.from(bytes, (b) => ALPHABET[b % 36]).join("")}`;
}

/** Whether a client-supplied id looks like one we (or Prisma) would make. */
export function isClientNoteId(id: unknown): id is string {
  return typeof id === "string" && /^c[a-z0-9]{20,32}$/.test(id);
}
