-- AlterTable
ALTER TABLE "Note" ADD COLUMN     "remindAt" TIMESTAMP(3),
ADD COLUMN     "reminderSentAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Note_remindAt_idx" ON "Note"("remindAt");

