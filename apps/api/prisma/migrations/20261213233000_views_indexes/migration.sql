-- CreateIndex
CREATE INDEX IF NOT EXISTS "cards_board_id_updated_at_idx" ON "cards"("board_id", "updated_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "cards_board_id_title_idx" ON "cards"("board_id", "title");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "cards_board_id_completed_at_idx" ON "cards"("board_id", "completed_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "cards_board_id_due_date_idx" ON "cards"("board_id", "due_date");
