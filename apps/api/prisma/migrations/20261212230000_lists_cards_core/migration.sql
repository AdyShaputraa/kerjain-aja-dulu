-- CreateTable
CREATE TABLE "lists" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "board_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cards" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "board_id" UUID NOT NULL,
    "list_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "position" TEXT NOT NULL,
    "due_date" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lists_board_id_position_key" ON "lists"("board_id", "position");

-- CreateIndex
CREATE INDEX "lists_organization_id_idx" ON "lists"("organization_id");

-- CreateIndex
CREATE INDEX "lists_board_id_archived_at_idx" ON "lists"("board_id", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "cards_list_id_position_key" ON "cards"("list_id", "position");

-- CreateIndex
CREATE INDEX "cards_organization_id_idx" ON "cards"("organization_id");

-- CreateIndex
CREATE INDEX "cards_board_id_list_id_position_idx" ON "cards"("board_id", "list_id", "position");

-- CreateIndex
CREATE INDEX "cards_board_id_deleted_at_idx" ON "cards"("board_id", "deleted_at");

-- CreateIndex
CREATE INDEX "cards_created_by_idx" ON "cards"("created_by");

-- CreateIndex
CREATE INDEX "cards_due_date_idx" ON "cards"("due_date");

-- AddForeignKey
ALTER TABLE "lists" ADD CONSTRAINT "lists_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lists" ADD CONSTRAINT "lists_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_board_id_fkey" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
