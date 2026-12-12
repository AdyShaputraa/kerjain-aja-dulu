import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { CreateLabelRequest, UpdateLabelRequest } from "../../lib/contracts/labels.js";
import type { DomainEventName, DomainEventPublisher } from "../../lib/domain-events.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type {
  LabelCardRecord,
  LabelRecord,
  LabelServiceRepository,
  LabelWithProjectRecord,
} from "./label.repository.js";

export interface LabelServiceDeps {
  repository: LabelServiceRepository;
  authorizer: ProjectAuthorizer;
  events?: DomainEventPublisher;
  now?: () => Date;
}

export interface LabelService {
  list(context: AuthContext, boardId: string): Promise<LabelRecord[]>;
  create(context: AuthContext, boardId: string, input: CreateLabelRequest): Promise<LabelRecord>;
  update(context: AuthContext, labelId: string, input: UpdateLabelRequest): Promise<LabelRecord>;
  remove(context: AuthContext, labelId: string): Promise<void>;
  addToCard(context: AuthContext, cardId: string, labelId: string): Promise<void>;
  removeFromCard(context: AuthContext, cardId: string, labelId: string): Promise<void>;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002"
  );
}

function labelNameTaken(): AppError {
  return new AppError(409, "Conflict", "A label with this name already exists on the board.", {
    code: "LABEL_NAME_TAKEN",
    errors: [{ path: "name", message: "Use a different label name." }],
  });
}

export function createLabelService(deps: LabelServiceDeps): LabelService {
  const events = deps.events;
  const now = deps.now ?? (() => new Date());

  async function loadLabel(context: AuthContext, labelId: string): Promise<LabelWithProjectRecord> {
    return requireTenantResource(await deps.repository.findById(context.tenant, labelId));
  }

  async function loadCard(context: AuthContext, cardId: string): Promise<LabelCardRecord> {
    const card = requireTenantResource(await deps.repository.findCard(context.tenant, cardId));

    if (card.listArchivedAt !== null) {
      requireTenantResource(null);
    }

    return card;
  }

  function publishEvent(
    name: DomainEventName,
    context: AuthContext,
    entity: { id: string; boardId: string },
    projectId: string,
    extra: Record<string, string | number | boolean | null | string[]> = {},
    occurredAt?: Date,
  ): void {
    const version = occurredAt ?? now();

    events?.publish({
      name,
      organizationId: context.tenant.organizationId,
      actorId: context.userId,
      occurredAt: version,
      payload: {
        entityId: entity.id,
        version: version.toISOString(),
        boardId: entity.boardId,
        projectId,
        ...extra,
      },
      dedupeKey: `${name}:${entity.id}:${version.toISOString()}:${JSON.stringify(extra)}`,
    });
  }

  return {
    async list(context, boardId) {
      const board = requireTenantResource(await deps.repository.findBoard(context.tenant, boardId));

      await deps.authorizer.authorize(context, board.projectId, "content:read");

      return deps.repository.list(context.tenant, boardId);
    },

    async create(context, boardId, input) {
      const board = requireTenantResource(await deps.repository.findBoard(context.tenant, boardId));

      await deps.authorizer.authorize(context, board.projectId, "content:update");

      try {
        const label = await deps.repository.create(context.tenant, boardId, {
          name: input.name,
          color: input.color,
        });

        publishEvent("label.created", context, label, board.projectId, { color: label.color });

        return label;
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw labelNameTaken();
        }

        throw error;
      }
    },

    async update(context, labelId, input) {
      const current = await loadLabel(context, labelId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      try {
        const label = requireTenantResource(
          await deps.repository.update(context.tenant, labelId, {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.color !== undefined ? { color: input.color } : {}),
          }),
        );

        publishEvent("label.updated", context, label, current.projectId, {
          fields: Object.keys(input).filter(
            (key) => input[key as keyof UpdateLabelRequest] !== undefined,
          ),
        });

        return label;
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw labelNameTaken();
        }

        throw error;
      }
    },

    async remove(context, labelId) {
      const current = await loadLabel(context, labelId);

      await deps.authorizer.authorize(context, current.projectId, "content:update");

      const removed = await deps.repository.remove(context.tenant, labelId);

      if (!removed) {
        requireTenantResource(null);
      }

      publishEvent("label.deleted", context, current, current.projectId);
    },

    async addToCard(context, cardId, labelId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:update");

      const label = await loadLabel(context, labelId);

      if (label.boardId !== card.boardId) {
        throw new AppError(400, "Validation Error", "The label belongs to another board.", {
          code: "LABEL_BOARD_MISMATCH",
          errors: [{ path: "labelId", message: "Choose a label from this board." }],
        });
      }

      await deps.repository.assign(context.tenant, cardId, label.id);
      publishEvent("card.label_added", context, card, card.projectId, { labelId: label.id });
    },

    async removeFromCard(context, cardId, labelId) {
      const card = await loadCard(context, cardId);

      await deps.authorizer.authorize(context, card.projectId, "content:update");

      const label = await loadLabel(context, labelId);

      if (label.boardId !== card.boardId) {
        throw new AppError(400, "Validation Error", "The label belongs to another board.", {
          code: "LABEL_BOARD_MISMATCH",
          errors: [{ path: "labelId", message: "Choose a label from this board." }],
        });
      }

      await deps.repository.unassign(context.tenant, cardId, label.id);
      publishEvent("card.label_removed", context, card, card.projectId, { labelId: label.id });
    },
  };
}
