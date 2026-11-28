import { NoteEditorClient } from "@/components/notes/note-editor-client";

interface NewNotePageProps {
  searchParams: Promise<{ folderId?: string; tag?: string }>;
}

export default async function NewNotePage({ searchParams }: NewNotePageProps) {
  const { folderId, tag } = await searchParams;
  return <NoteEditorClient isNew folderId={folderId} initialTags={tag ? [tag] : undefined} />;
}
