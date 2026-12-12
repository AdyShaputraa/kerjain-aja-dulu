-- Full-text search vectors (weighted title/name A, description B).
ALTER TABLE "projects"
  ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce("name", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce("description", '')), 'B')
  ) STORED;

ALTER TABLE "boards"
  ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce("name", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce("description", '')), 'B')
  ) STORED;

ALTER TABLE "cards"
  ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce("title", '')), 'A') ||
    setweight(to_tsvector('simple', coalesce("description", '')), 'B')
  ) STORED;

CREATE INDEX "projects_search_vector_idx" ON "projects" USING GIN ("search_vector");
CREATE INDEX "boards_search_vector_idx" ON "boards" USING GIN ("search_vector");
CREATE INDEX "cards_search_vector_idx" ON "cards" USING GIN ("search_vector");

-- Board filter indexes.
CREATE INDEX "cards_board_id_due_date_idx" ON "cards"("board_id", "due_date");
CREATE INDEX "card_assignees_user_id_card_id_idx" ON "card_assignees"("user_id", "card_id");
CREATE INDEX "card_labels_label_id_card_id_idx" ON "card_labels"("label_id", "card_id");
