import { NoteEditorClient } from "@/components/notes/note-editor-client";

interface NewNotePageProps {
  searchParams: Promise<{ folderId?: string }>;
}

export default async function NewNotePage({ searchParams }: NewNotePageProps) {
  const { folderId } = await searchParams;
  return <NoteEditorClient isNew folderId={folderId} />;
}
