import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "../src/lib/prisma";
import { boardServiceRepository } from "../src/modules/boards/board.repository";
import { createTenantContext } from "../src/modules/tenancy/tenant-context";

const hasDatabase = Boolean(process.env["DATABASE_URL"]);

describe.skipIf(!hasDatabase)("board performance", () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 100_000)}`;
  let organizationId: string;
  let boardId: string;

  beforeAll(async () => {
    const organization = await prisma.organization.create({
      data: { name: `Perf ${suffix}`, slug: `perf-${suffix}` },
    });

    organizationId = organization.id;

    const project = await prisma.project.create({
      data: {
        organizationId,
        name: "Load test",
        key: `P${Date.now().toString(36).toUpperCase().slice(-6)}`,
      },
    });
    const board = await prisma.board.create({
      data: { organizationId, projectId: project.id, name: "500 cards" },
    });

    boardId = board.id;

    const lists = Array.from({ length: 5 }, (_, index) => ({
      id: randomUUID(),
      organizationId,
      boardId,
      name: `List ${index}`,
      position: `a${index}`,
    }));

    await prisma.list.createMany({ data: lists });

    await prisma.card.createMany({
      data: Array.from({ length: 500 }, (_, index) => ({
        id: randomUUID(),
        organizationId,
        boardId,
        listId: lists[index % lists.length]?.id as string,
        title: `Card ${index}`,
        position: `a${String(index).padStart(5, "0")}`,
        type: "task" as const,
        isSubtask: false,
      })),
    });
    await prisma.$executeRawUnsafe('ANALYZE "cards"');
  });

  afterAll(async () => {
    if (organizationId) {
      await prisma.organization.deleteMany({ where: { id: organizationId } });
    }

    await prisma.$disconnect();
  });

  it("reads a 500-card snapshot within the target budget", async () => {
    const tenant = createTenantContext({ organizationId });
    const durations: number[] = [];

    for (let index = 0; index < 10; index += 1) {
      const started = performance.now();
      const content = await boardServiceRepository.snapshotContent(tenant, boardId, {
        assigneeIds: [],
        labelIds: [],
        customFields: [],
      });

      durations.push(performance.now() - started);
      expect(content.cards).toHaveLength(500);
      expect(content.lists).toHaveLength(5);
    }

    const sorted = [...durations].sort((left, right) => left - right);
    const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0;

    expect(p95).toBeLessThan(1_000);
  });

  it("uses the partial board snapshot index for active cards", async () => {
    const plan = await prisma.$transaction(async (transaction) => {
      await transaction.$executeRawUnsafe("SET LOCAL enable_seqscan = off");

      return transaction.$queryRawUnsafe<unknown[]>(
        `EXPLAIN (FORMAT JSON)
         SELECT id FROM cards
         WHERE board_id = $1::uuid AND deleted_at IS NULL AND is_subtask = false
         ORDER BY list_id, position`,
        boardId,
      );
    });

    expect(JSON.stringify(plan)).not.toContain("Seq Scan");
    expect(JSON.stringify(plan)).toContain("Index Name");
  });

  it("creates the partial board snapshot index", async () => {
    const indexes = await prisma.$queryRawUnsafe<{ indexname: string }[]>(
      "SELECT indexname FROM pg_indexes WHERE indexname = 'cards_board_snapshot_idx'",
    );

    expect(indexes).toHaveLength(1);
  });

  it("keeps the membership lookup index available for tenant resolution", async () => {
    const indexes = await prisma.$queryRawUnsafe<{ indexname: string }[]>(
      "SELECT indexname FROM pg_indexes WHERE indexname = 'memberships_user_active_idx'",
    );

    expect(indexes).toHaveLength(1);
  });
});
