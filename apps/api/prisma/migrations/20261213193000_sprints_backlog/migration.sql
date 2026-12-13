-- CreateEnum
CREATE TYPE "CardType" AS ENUM ('task', 'bug', 'story');

-- CreateEnum
CREATE TYPE "SprintStatus" AS ENUM ('planned', 'active', 'completed');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'sprint';

-- AlterTable
ALTER TABLE "cards" ADD COLUMN     "type" "CardType" NOT NULL DEFAULT 'task',
ADD COLUMN     "sprint_id" UUID,
ADD COLUMN     "backlog_rank" TEXT;

-- AlterTable
ALTER TABLE "activities" ALTER COLUMN "board_id" DROP NOT NULL,
ADD COLUMN     "sprint_id" UUID;

-- CreateTable
CREATE TABLE "sprints" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "status" "SprintStatus" NOT NULL DEFAULT 'planned',
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sprints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sprints_organization_id_idx" ON "sprints"("organization_id");

-- CreateIndex
CREATE INDEX "sprints_project_id_status_idx" ON "sprints"("project_id", "status");

-- CreateIndex
CREATE INDEX "sprints_created_by_idx" ON "sprints"("created_by");

-- A project can have at most one active sprint at a time.
CREATE UNIQUE INDEX "sprints_one_active_per_project" ON "sprints"("project_id") WHERE "status" = 'active';

-- CreateIndex
CREATE INDEX "cards_sprint_id_idx" ON "cards"("sprint_id");

-- CreateIndex
CREATE INDEX "cards_board_id_sprint_id_idx" ON "cards"("board_id", "sprint_id");

-- CreateIndex
CREATE INDEX "activities_sprint_id_created_at_id_idx" ON "activities"("sprint_id", "created_at", "id");

-- Backfill a stable backlog rank for existing cards. Every card that is not a
-- subtask or deleted starts outside a sprint, so it belongs to the backlog.
UPDATE "cards" AS card
SET "backlog_rank" = ranked.rank
FROM (
    SELECT
        c."id",
        lpad(row_number() OVER (PARTITION BY b."project_id" ORDER BY c."created_at", c."id")::text, 12, '0') AS rank
    FROM "cards" c
    JOIN "boards" b ON b."id" = c."board_id"
    WHERE c."parent_card_id" IS NULL
      AND c."deleted_at" IS NULL
) AS ranked
WHERE card."id" = ranked."id";

-- AddForeignKey
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprints" ADD CONSTRAINT "sprints_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;
