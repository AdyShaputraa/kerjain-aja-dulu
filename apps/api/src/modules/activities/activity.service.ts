import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { ActivityQuery } from "../../lib/contracts/activities.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  ActivityBoardRecord,
  ActivityCardRecord,
  ActivityCursorRecord,
  ActivityRecord,
  ActivityServiceRepository,
  ActivitySprintRecord,
} from "./activity.repository.js";

export interface ActivityPage {
  activities: ActivityRecord[];
  nextCursor: string | null;
}

export interface ActivityServiceDeps {
  repository: ActivityServiceRepository;
  authorizer: ProjectAuthorizer;
}

export interface ActivityService {
  listForCard(context: AuthContext, cardId: string, query: ActivityQuery): Promise<ActivityPage>;
  listForBoard(context: AuthContext, boardId: string, query: ActivityQuery): Promise<ActivityPage>;
  listForSprint(
    context: AuthContext,
    sprintId: string,
    query: ActivityQuery,
  ): Promise<ActivityPage>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalidCursor(): AppError {
  return new AppError(400, "Validation Error", "The activity cursor is invalid.", {
    code: "INVALID_CURSOR",
    errors: [{ path: "cursor", message: "Use the cursor returned by the previous page." }],
  });
}

export function encodeActivityCursor(cursor: ActivityCursorRecord): string {
  return Buffer.from(`${cursor.createdAt.toISOString()}|${cursor.id}`).toString("base64url");
}

export function decodeActivityCursor(value: string | undefined): ActivityCursorRecord | undefined {
  if (value === undefined) {
    return undefined;
  }

  try {
    const decoded = Buffer.from(value, "base64url").toString("utf8");
    const separator = decoded.lastIndexOf("|");

    if (separator <= 0) {
      throw invalidCursor();
    }

    const createdAt = new Date(decoded.slice(0, separator));
    const id = decoded.slice(separator + 1);

    if (Number.isNaN(createdAt.getTime()) || !UUID_PATTERN.test(id)) {
      throw invalidCursor();
    }

    return { createdAt, id };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw invalidCursor();
  }
}

function paginate(rows: ActivityRecord[], limit: number): ActivityPage {
  const hasMore = rows.length > limit;
  const activities = hasMore ? rows.slice(0, limit) : rows;
  const last = activities.at(-1);

  return {
    activities,
    nextCursor:
      hasMore && last !== undefined
        ? encodeActivityCursor({ createdAt: last.createdAt, id: last.id })
        : null,
  };
}

export function createActivityService(deps: ActivityServiceDeps): ActivityService {
  async function loadCard(context: AuthContext, cardId: string): Promise<ActivityCardRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function loadBoard(context: AuthContext, boardId: string): Promise<ActivityBoardRecord> {
    return requireTenantResource(await deps.repository.findBoard(context.tenant, boardId));
  }

  async function loadSprint(context: AuthContext, sprintId: string): Promise<ActivitySprintRecord> {
    return requireTenantResource(await deps.repository.findSprint(context.tenant, sprintId));
  }

  return {
    async listForCard(context, cardId, query) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:read");

      const rows = await deps.repository.listByCard(context.tenant, cardId, {
        limit: query.limit,
        cursor: decodeActivityCursor(query.cursor),
      });

      return paginate(rows, query.limit);
    },

    async listForBoard(context, boardId, query) {
      const board = await loadBoard(context, boardId);

      await deps.authorizer.authorize(context, board.projectId, "content:read");

      const rows = await deps.repository.listByBoard(context.tenant, boardId, {
        limit: query.limit,
        cursor: decodeActivityCursor(query.cursor),
      });

      return paginate(rows, query.limit);
    },

    async listForSprint(context, sprintId, query) {
      const sprint = await loadSprint(context, sprintId);

      await deps.authorizer.authorize(context, sprint.projectId, "content:read");

      const rows = await deps.repository.listBySprint(context.tenant, sprintId, {
        limit: query.limit,
        cursor: decodeActivityCursor(query.cursor),
      });

      return paginate(rows, query.limit);
    },
  };
}
