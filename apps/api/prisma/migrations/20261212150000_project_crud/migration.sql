-- AlterTable
ALTER TABLE "projects"
  ADD COLUMN "key" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "archived_at" TIMESTAMP(3),
  ADD COLUMN "created_by" UUID;

-- Backfill keys for existing projects before enforcing NOT NULL.
UPDATE "projects"
SET "key" = UPPER(SUBSTRING(MD5("id"::TEXT), 1, 8))
WHERE "key" IS NULL;

ALTER TABLE "projects" ALTER COLUMN "key" SET NOT NULL;

-- CreateTable
CREATE TABLE "project_favorites" (
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_favorites_pkey" PRIMARY KEY ("project_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "projects_organization_id_key_key" ON "projects"("organization_id", "key");

-- CreateIndex
CREATE INDEX "projects_created_by_idx" ON "projects"("created_by");

-- CreateIndex
CREATE INDEX "project_favorites_user_id_idx" ON "project_favorites"("user_id");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_favorites" ADD CONSTRAINT "project_favorites_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_favorites" ADD CONSTRAINT "project_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
