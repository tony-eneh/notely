import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Feather } from "lucide-react";
import { format } from "date-fns";

import { db } from "@/lib/db";
import { NoteRenderer } from "@/components/notes/note-renderer";

interface SharedNotePageProps {
  params: Promise<{ token: string }>;
}

// Tokens are base64url; anything else can't match and skips the query.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

async function findShared(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null;
  return db.note.findFirst({
    where: { shareToken: token, deletedAt: null },
    select: { title: true, content: true, updatedAt: true },
  });
}

export async function generateMetadata({ params }: SharedNotePageProps): Promise<Metadata> {
  const note = await findShared((await params).token);
  return {
    title: note ? `${note.title || "Untitled"} · Notely` : "Note not found · Notely",
    // Shared by link, not published: keep it out of search engines.
    robots: { index: false, follow: false },
  };
}

/** Public, read-only view of a note shared by link. */
export default async function SharedNotePage({ params }: SharedNotePageProps) {
  const note = await findShared((await params).token);
  if (!note) notFound();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/40">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
            <Feather className="h-4 w-4 text-primary" />
            Notely
          </Link>
          <span className="text-xs text-muted-foreground">Shared note, read-only</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-display text-4xl font-bold leading-tight">{note.title || "Untitled"}</h1>
        <p className="mt-2 mb-8 text-xs uppercase tracking-widest text-muted-foreground">
          Updated {format(note.updatedAt, "d MMMM yyyy")}
        </p>
        {/* Kept out of session replays: this is someone's note. */}
        <div className="ph-no-capture">
          <NoteRenderer content={note.content} shareToken={(await params).token} />
        </div>
      </main>
    </div>
  );
}
