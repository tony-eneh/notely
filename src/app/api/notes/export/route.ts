import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exportFileName, plateToMarkdown } from "@/lib/markdown";
import { createZip, uniqueName, type ZipEntry } from "@/lib/zip";

// Exporting every note can mean a lot of rows; allow more than the default.
export const maxDuration = 60;

/** A directory name safe on Windows, macOS and Linux. */
function dirName(name: string): string {
  return exportFileName(name, "x").slice(0, -2);
}

// GET /api/notes/export - All the user's notes (not the Trash) as a .zip of
// Markdown files. Collections become folders, archived notes go in Archive/.
export async function GET() {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const notes = await db.note.findMany({
      where: { userId, deletedAt: null },
      select: {
        title: true,
        content: true,
        isArchived: true,
        updatedAt: true,
        folder: { select: { name: true, parent: { select: { name: true } } } },
        tags: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const taken = new Set<string>();
    const entries: ZipEntry[] = notes.map((note) => {
      const dirs = [
        note.isArchived ? "Archive" : null,
        note.folder?.parent ? dirName(note.folder.parent.name) : null,
        note.folder ? dirName(note.folder.name) : null,
      ].filter(Boolean);
      const path = [...dirs, exportFileName(note.title)].join("/");

      // Tags have no Markdown syntax of their own; keep them as a line.
      const tagLine = note.tags.length ? `Tags: ${note.tags.map((t) => `#${t.name}`).join(" ")}\n\n` : "";
      const markdown = plateToMarkdown(note.content, note.title);
      const [heading, ...rest] = markdown.split("\n\n");
      const body = tagLine ? [heading, tagLine.trimEnd(), ...rest].join("\n\n") : markdown;

      return { name: uniqueName(path, taken), data: body, modified: note.updatedAt };
    });

    const zip = createZip(entries);
    const date = new Date().toISOString().slice(0, 10);

    return new NextResponse(zip as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="notely-export-${date}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[NOTES_EXPORT]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
