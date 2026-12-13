import { AppError } from "../../lib/app-error.js";
import { requireTenantResource } from "../tenancy/tenant-context.js";

import type { PresenceMember } from "../../lib/contracts/realtime.js";
import type { ProjectAuthorizer } from "../rbac/project-authorization.js";
import type { AuthContext } from "../tenancy/tenant.service.js";
import type { PresenceStore } from "./realtime.presence.js";
import type { RealtimeBoardRecord, RealtimeServiceRepository } from "./realtime.repository.js";

export interface RealtimeServiceDeps {
  repository: RealtimeServiceRepository;
  authorizer: ProjectAuthorizer;
  presence: PresenceStore;
  now?: () => Date;
}

export interface PresenceSnapshot {
  boardId: string;
  users: PresenceMember[];
}

export interface RealtimeService {
  authorizeBoard(context: AuthContext, boardId: string): Promise<RealtimeBoardRecord>;
  authorizeProject(context: AuthContext, projectId: string): Promise<{ id: string }>;
  listPresence(context: AuthContext, boardId: string): Promise<PresenceMember[]>;
  join(context: AuthContext, boardId: string): Promise<PresenceSnapshot>;
  leave(context: AuthContext, boardId: string): Promise<PresenceSnapshot>;
  removePresence(
    context: Pick<AuthContext, "userId" | "tenant">,
    boardId: string,
  ): Promise<PresenceSnapshot>;
  heartbeat(context: AuthContext, boardId: string): Promise<void>;
}

export function createRealtimeService(deps: RealtimeServiceDeps): RealtimeService {
  const now = deps.now ?? (() => new Date());

  async function authorizeBoard(
    context: AuthContext,
    boardId: string,
  ): Promise<RealtimeBoardRecord> {
    const board = requireTenantResource(await deps.repository.findBoard(context.tenant, boardId));

    await deps.authorizer.authorize(context, board.projectId, "content:read");

    return board;
  }

  async function authorizeProject(
    context: AuthContext,
    projectId: string,
  ): Promise<{ id: string }> {
    const project = requireTenantResource(
      await deps.repository.findProject(context.tenant, projectId),
    );

    await deps.authorizer.authorize(context, project.id, "content:read");

    return project;
  }

  async function profileFor(context: AuthContext, timestamp: string): Promise<PresenceMember> {
    const member = await deps.repository.findActiveMember(context.tenant, context.userId);

    if (member === null) {
      throw new AppError(403, "Forbidden", "You are not an active organization member.", {
        code: "FORBIDDEN",
      });
    }

    return {
      userId: member.userId,
      name: member.name,
      email: member.email,
      joinedAt: timestamp,
      lastSeenAt: timestamp,
    };
  }

  return {
    authorizeBoard,
    authorizeProject,

    async listPresence(context, boardId) {
      await authorizeBoard(context, boardId);

      return deps.presence.list(boardId);
    },

    async join(context, boardId) {
      await authorizeBoard(context, boardId);

      const timestamp = now().toISOString();
      const member = await profileFor(context, timestamp);
      const users = await deps.presence.add(boardId, member);

      return { boardId, users };
    },

    async leave(context, boardId) {
      const users = await deps.presence.remove(boardId, context.userId);

      return { boardId, users };
    },

    async removePresence(context, boardId) {
      const users = await deps.presence.remove(boardId, context.userId);

      return { boardId, users };
    },

    async heartbeat(context, boardId) {
      await deps.presence.heartbeat(boardId, context.userId);
    },
  };
}
