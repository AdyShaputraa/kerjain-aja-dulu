import { AppError } from "../../lib/app-error.js";
import { InvalidMoveBoundsError } from "../../lib/move-bounds.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type {
  CreateChecklistItemRequest,
  MoveChecklistItemRequest,
  UpdateChecklistItemRequest,
} from "../../lib/contracts/checklists.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  ChecklistCardRecord,
  ChecklistItemRecord,
  ChecklistItemWithCardRecord,
  ChecklistMoveBounds,
  ChecklistServiceRepository,
} from "./checklist.repository.js";

export interface ChecklistServiceDeps {
  repository: ChecklistServiceRepository;
  authorizer: ProjectAuthorizer;
  now?: () => Date;
}

export interface ChecklistService {
  list(context: AuthContext, cardId: string): Promise<ChecklistItemRecord[]>;
  create(
    context: AuthContext,
    cardId: string,
    input: CreateChecklistItemRequest,
  ): Promise<ChecklistItemRecord>;
  update(
    context: AuthContext,
    itemId: string,
    input: UpdateChecklistItemRequest,
  ): Promise<ChecklistItemRecord>;
  remove(context: AuthContext, itemId: string): Promise<void>;
  move(
    context: AuthContext,
    itemId: string,
    input: MoveChecklistItemRequest,
  ): Promise<ChecklistItemRecord>;
}

function boundsFrom(input: MoveChecklistItemRequest): ChecklistMoveBounds {
  return {
    beforeId: input.beforeId ?? null,
    afterId: input.afterId ?? null,
  };
}

function mapMoveError(error: unknown): never {
  if (error instanceof InvalidMoveBoundsError) {
    const field =
      error.reason === "anchor_not_found" || error.reason === "anchor_in_other_collection"
        ? "beforeId"
        : "afterId";
    const message =
      error.reason === "inverted_bounds"
        ? "The position bounds are inverted or identical."
        : error.reason === "self_reference"
          ? "A checklist item cannot be positioned relative to itself."
          : "The position anchor was not found on this card.";

    throw new AppError(400, "Validation Error", "The checklist move bounds are invalid.", {
      code: "INVALID_MOVE_BOUNDS",
      errors: [{ path: field, message }],
    });
  }

  if (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "PositionExhaustedError"
  ) {
    throw new AppError(
      409,
      "Conflict",
      "The checklist item could not be placed because no fractional position is available.",
      { code: "POSITION_CONFLICT" },
    );
  }

  throw error;
}

export function createChecklistService(deps: ChecklistServiceDeps): ChecklistService {
  const now = deps.now ?? (() => new Date());

  async function loadCard(context: AuthContext, cardId: string): Promise<ChecklistCardRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  async function loadItem(
    context: AuthContext,
    itemId: string,
  ): Promise<ChecklistItemWithCardRecord> {
    const item = requireTenantResource(await deps.repository.findItem(context.tenant, itemId));

    if (item.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return item;
  }

  return {
    async list(context, cardId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:read");

      return deps.repository.list(context.tenant, cardId);
    },

    async create(context, cardId, input) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:update");

      return deps.repository.create(context.tenant, cardId, input.content);
    },

    async update(context, itemId, input) {
      const current = await loadItem(context, itemId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const item = requireTenantResource(
        await deps.repository.update(context.tenant, itemId, {
          ...(input.content !== undefined ? { content: input.content } : {}),
          ...(input.completed !== undefined ? { completedAt: input.completed ? now() : null } : {}),
        }),
      );

      return item;
    },

    async remove(context, itemId) {
      const current = await loadItem(context, itemId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const removed = await deps.repository.remove(context.tenant, itemId);

      if (!removed) {
        requireTenantResource(null);
      }
    },

    async move(context, itemId, input) {
      const current = await loadItem(context, itemId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      let item: ChecklistItemRecord | null;

      try {
        item = await deps.repository.move(
          context.tenant,
          itemId,
          current.cardId,
          boundsFrom(input),
        );
      } catch (error) {
        mapMoveError(error);
      }

      return requireTenantResource(item);
    },
  };
}
