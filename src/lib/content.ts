/**
 * Flattens Plate's nested JSON document into plain text for search and AI
 * prompts. Every leaf node carries a `text` string; everything else nests
 * through `children`.
 */
export function extractPlainText(content: unknown): string {
  if (!Array.isArray(content)) return "";

  const extractText = (node: unknown): string => {
    if (!node || typeof node !== "object") return "";

    const record = node as { type?: unknown; text?: unknown; children?: unknown };
    if (typeof record.text === "string") return record.text;
    if (Array.isArray(record.children)) {
      // Table cells and rows would otherwise run together into one word.
      const separator = record.type === "table" ? "\n" : record.type === "tr" ? " " : "";
      return record.children.map(extractText).join(separator);
    }
    return "";
  };

  return content.map(extractText).join("\n").trim();
}

/**
 * Short fingerprint of the text a summary was made from (32-bit FNV-1a).
 * Not for security: it only has to change when the note's text changes, and
 * it runs on both server and client, so no crypto APIs.
 */
export function summarySourceHash(plainText: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < plainText.length; i++) {
    hash ^= plainText.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
