import { Prisma } from "@prisma/client";

import { prisma } from "../../lib/prisma.js";

import type { SearchResultType, SearchType } from "../../lib/contracts/search.js";
import type { TenantContext } from "../tenancy/tenant-context.js";

export interface SearchRow {
  id: string;
  type: SearchResultType;
  title: string;
  description: string | null;
  projectId: string;
  projectName: string;
  boardId: string | null;
  boardName: string | null;
  rank: number;
  updatedAt: Date;
}

export interface SearchCursor {
  rank: number;
  updatedAt: Date;
  id: string;
}

export interface SearchOptions {
  type: SearchType;
  limit: number;
  cursor?: SearchCursor;
}

export interface SearchRepository {
  search(tenant: TenantContext, query: string, options: SearchOptions): Promise<SearchRow[]>;
}

function projectSource(query: string, organizationId: string): Prisma.Sql {
  return Prisma.sql`
    SELECT
      'project'::text AS type,
      p.id,
      p.name AS title,
      p.description,
      p.id AS "projectId",
      p.name AS "projectName",
      NULL::uuid AS "boardId",
      NULL::text AS "boardName",
      round(ts_rank(p.search_vector, websearch_to_tsquery('simple', ${query}))::numeric, 6)::float8 AS rank,
      p.updated_at AS "updatedAt"
    FROM projects p
    WHERE p.organization_id = ${organizationId}::uuid
      AND p.deleted_at IS NULL
      AND p.search_vector @@ websearch_to_tsquery('simple', ${query})
  `;
}

function boardSource(query: string, organizationId: string): Prisma.Sql {
  return Prisma.sql`
    SELECT
      'board'::text AS type,
      b.id,
      b.name AS title,
      b.description,
      b.project_id AS "projectId",
      p.name AS "projectName",
      b.id AS "boardId",
      b.name AS "boardName",
      round(ts_rank(b.search_vector, websearch_to_tsquery('simple', ${query}))::numeric, 6)::float8 AS rank,
      b.updated_at AS "updatedAt"
    FROM boards b
    JOIN projects p ON p.id = b.project_id
    WHERE b.organization_id = ${organizationId}::uuid
      AND b.deleted_at IS NULL
      AND p.deleted_at IS NULL
      AND b.search_vector @@ websearch_to_tsquery('simple', ${query})
  `;
}

function cardSource(query: string, organizationId: string): Prisma.Sql {
  return Prisma.sql`
    SELECT
      'card'::text AS type,
      c.id,
      c.title,
      c.description,
      b.project_id AS "projectId",
      p.name AS "projectName",
      b.id AS "boardId",
      b.name AS "boardName",
      round(ts_rank(c.search_vector, websearch_to_tsquery('simple', ${query}))::numeric, 6)::float8 AS rank,
      c.updated_at AS "updatedAt"
    FROM cards c
    JOIN lists l ON l.id = c.list_id
    JOIN boards b ON b.id = c.board_id
    JOIN projects p ON p.id = b.project_id
    WHERE c.organization_id = ${organizationId}::uuid
      AND c.deleted_at IS NULL
      AND c.parent_card_id IS NULL
      AND l.archived_at IS NULL
      AND b.deleted_at IS NULL
      AND p.deleted_at IS NULL
      AND c.search_vector @@ websearch_to_tsquery('simple', ${query})
  `;
}

export const searchRepository: SearchRepository = {
  async search(tenant, query, options) {
    const sources =
      options.type === "all"
        ? [
            projectSource(query, tenant.organizationId),
            boardSource(query, tenant.organizationId),
            cardSource(query, tenant.organizationId),
          ]
        : options.type === "project"
          ? [projectSource(query, tenant.organizationId)]
          : options.type === "board"
            ? [boardSource(query, tenant.organizationId)]
            : [cardSource(query, tenant.organizationId)];
    const union = Prisma.join(sources, " UNION ALL ");
    const cursorClause = options.cursor
      ? Prisma.sql`WHERE (
          rank < ${options.cursor.rank}
          OR (rank = ${options.cursor.rank} AND "updatedAt" < ${options.cursor.updatedAt})
          OR (rank = ${options.cursor.rank} AND "updatedAt" = ${options.cursor.updatedAt} AND id < ${options.cursor.id}::uuid)
        )`
      : Prisma.empty;

    return prisma.$queryRaw<SearchRow[]>(Prisma.sql`
      SELECT * FROM (
        ${union}
      ) AS results
      ${cursorClause}
      ORDER BY rank DESC, "updatedAt" DESC, id DESC
      LIMIT ${options.limit + 1}
    `);
  },
};
