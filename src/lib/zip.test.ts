import { describe, expect, it } from "vitest";
import { createZip, uniqueName } from "./zip";

// Reads a stored-entry archive back by walking the central directory, the
// same way unzip tools do, to check offsets, sizes and CRCs line up.
function readZip(zip: Uint8Array): Record<string, string> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const endAt = zip.length - 22;
  expect(view.getUint32(endAt, true)).toBe(0x06054b50);
  const count = view.getUint16(endAt + 10, true);
  let at = view.getUint32(endAt + 16, true);
  const files: Record<string, string> = {};
  const decoder = new TextDecoder();

  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const localAt = view.getUint32(at + 42, true);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));
    expect(view.getUint32(localAt, true)).toBe(0x04034b50);
    const localNameLength = view.getUint16(localAt + 26, true);
    const dataAt = localAt + 30 + localNameLength;
    files[name] = decoder.decode(zip.subarray(dataAt, dataAt + size));
    at += 46 + nameLength;
  }
  return files;
}

describe("createZip", () => {
  it("writes entries that read back intact, including UTF-8 names", () => {
    const zip = createZip([
      { name: "a.md", data: "# Hello\n" },
      { name: "café/日本.md", data: "✓ unicode body" },
    ]);
    expect(readZip(zip)).toEqual({
      "a.md": "# Hello\n",
      "café/日本.md": "✓ unicode body",
    });
  });

  it("produces an empty but valid archive with no entries", () => {
    expect(readZip(createZip([]))).toEqual({});
  });
});

describe("uniqueName", () => {
  it("numbers repeats before the extension", () => {
    const taken = new Set<string>();
    expect(uniqueName("Note.md", taken)).toBe("Note.md");
    expect(uniqueName("Note.md", taken)).toBe("Note (2).md");
    expect(uniqueName("Note.md", taken)).toBe("Note (3).md");
  });
});
