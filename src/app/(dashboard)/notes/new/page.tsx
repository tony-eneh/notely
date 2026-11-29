import { NoteEditorClient } from "@/components/notes/note-editor-client";

interface NewNotePageProps {
  searchParams: Promise<{ folderId?: string; tag?: string; record?: string }>;
}

export default async function NewNotePage({ searchParams }: NewNotePageProps) {
  const { folderId, tag, record } = await searchParams;
  return (
    <NoteEditorClient
      isNew
      folderId={folderId}
      initialTags={tag ? [tag] : undefined}
      startRecording={record === "1"}
    />
  );
}
