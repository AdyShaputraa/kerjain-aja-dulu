-- Hot-path indexes found during the 400-1,000 user load test.
-- Prisma does not model partial indexes, so they are created here explicitly.

-- Board snapshots filter deleted cards and subtasks before ordering by list/position.
CREATE INDEX "cards_board_snapshot_idx"
  ON "cards" ("board_id", "list_id", "position")
  WHERE "deleted_at" IS NULL AND "is_subtask" = false;

-- List and calendar views filter active cards by due date.
CREATE INDEX "cards_board_due_active_idx"
  ON "cards" ("board_id", "due_date")
  WHERE "deleted_at" IS NULL AND "is_subtask" = false;

-- Tenant resolution runs on every authenticated request.
CREATE INDEX "memberships_user_active_idx"
  ON "memberships" ("user_id", "organization_id")
  WHERE "status" = 'active';

-- Notification unread counts and the notification center.
CREATE INDEX "notifications_user_unread_idx"
  ON "notifications" ("user_id", "created_at")
  WHERE "read_at" IS NULL;

-- Project and board lists ordered by recency/position.
CREATE INDEX "projects_org_active_created_idx"
  ON "projects" ("organization_id", "created_at" DESC)
  WHERE "deleted_at" IS NULL;

CREATE INDEX "boards_project_active_created_idx"
  ON "boards" ("project_id", "created_at" DESC)
  WHERE "deleted_at" IS NULL;
