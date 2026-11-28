import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import { format } from "date-fns";

import { db } from "@/lib/db";
import { NoteRenderer } from "@/components/notes/note-renderer";
import { PrintOnLoad } from "./print-on-load";

interface PrintPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * A clean, print-styled page of one note, which opens the print dialog so
 * the note can be saved as a PDF ("Export as PDF" in the editor).
 */
export default async function PrintNotePage({ params }: PrintPageProps) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const { id } = await params;
  const note = await db.note.findFirst({
    where: { id, userId },
    select: { title: true, content: true, updatedAt: true, tags: { select: { name: true } } },
  });
  if (!note) notFound();

  return (
    <main className="mx-auto max-w-3xl bg-white px-8 py-10 text-black print:max-w-none print:p-0">
      <title>{note.title || "Untitled"}</title>
      <h1 className="font-display text-4xl font-bold leading-tight">{note.title || "Untitled"}</h1>
      <p className="mt-2 mb-8 text-xs uppercase tracking-widest text-neutral-500">
        {format(note.updatedAt, "d MMMM yyyy")}
        {note.tags.length > 0 && ` · ${note.tags.map((t) => `#${t.name}`).join(" ")}`}
      </p>
      {/* The owner is signed in here, so their uploaded images can load. */}
      <NoteRenderer content={note.content} privateImages />
      <PrintOnLoad />
    </main>
  );
}
