-- Tags were global: unique by name and shared by every user, so one user's
-- tag colour applied to everyone. Make each tag belong to one user.
--
-- Hand-written: the generated "ADD COLUMN userId TEXT NOT NULL" fails as soon
-- as any tag row exists, and shared tags have to be split per user.

-- 1. Names only need to be unique per user from now on. Dropped first so the
--    per-user copies below can reuse a name.
DROP INDEX "Tag_name_key";

-- 2. Owner column, nullable while existing rows are assigned.
ALTER TABLE "Tag" ADD COLUMN "userId" TEXT;

-- 3. Every (tag, user) pair that is actually in use.
CREATE TEMP TABLE "_tag_owner" AS
SELECT DISTINCT nt."B" AS tag_id, n."userId" AS user_id
FROM "_NoteToTag" nt
JOIN "Note" n ON n."id" = nt."A";

-- The first user (by id) keeps the original row...
UPDATE "Tag" t
SET "userId" = o.user_id
FROM (
  SELECT tag_id, MIN(user_id) AS user_id
  FROM "_tag_owner"
  GROUP BY tag_id
) o
WHERE t."id" = o.tag_id;

-- ...and every other user of the same tag gets a copy.
CREATE TEMP TABLE "_tag_copy" AS
SELECT
  o.tag_id AS old_id,
  o.user_id,
  'c' || md5(o.tag_id || ':' || o.user_id || ':' || random()::text) AS new_id
FROM "_tag_owner" o
JOIN "Tag" t ON t."id" = o.tag_id
WHERE o.user_id <> t."userId";

INSERT INTO "Tag" ("id", "name", "color", "userId")
SELECT c.new_id, t."name", t."color", c.user_id
FROM "_tag_copy" c
JOIN "Tag" t ON t."id" = c.old_id;

-- Point those users' notes at their own copy.
UPDATE "_NoteToTag" nt
SET "B" = c.new_id
FROM "_tag_copy" c, "Note" n
WHERE nt."B" = c.old_id
  AND n."id" = nt."A"
  AND n."userId" = c.user_id;

DROP TABLE "_tag_copy";
DROP TABLE "_tag_owner";

-- 4. A tag no note uses has no owner to give it.
DELETE FROM "Tag" WHERE "userId" IS NULL;

-- 5. Constraints.
ALTER TABLE "Tag" ALTER COLUMN "userId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Tag_userId_idx" ON "Tag"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_userId_name_key" ON "Tag"("userId", "name");

-- AddForeignKey
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
