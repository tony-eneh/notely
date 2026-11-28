-- Stored embeddings for AI search (pgvector). Neon ships the extension;
-- creating it is a no-op where it already exists.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "NoteEmbedding" (
    "noteId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "embedding" vector(1536) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoteEmbedding_pkey" PRIMARY KEY ("noteId")
);

-- CreateIndex
CREATE INDEX "NoteEmbedding_userId_idx" ON "NoteEmbedding"("userId");

-- Approximate nearest-neighbour index for cosine distance (<=>).
CREATE INDEX "NoteEmbedding_embedding_idx" ON "NoteEmbedding" USING hnsw ("embedding" vector_cosine_ops);

-- AddForeignKey
ALTER TABLE "NoteEmbedding" ADD CONSTRAINT "NoteEmbedding_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE CASCADE ON UPDATE CASCADE;
