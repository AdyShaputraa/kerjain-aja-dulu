import { createServer } from "node:http";

import { io } from "socket.io-client";

import { createApp } from "../src/app.js";
import { createAccessTokenService, type AccessTokenService } from "../src/lib/access-token.js";
import { domainEvents } from "../src/lib/domain-events.js";
import { createLogger } from "../src/lib/logger.js";
import { prisma } from "../src/lib/prisma.js";
import { createProjectAuthorizer } from "../src/modules/rbac/project-authorization.js";
import { createRbacPolicy } from "../src/modules/rbac/rbac.policy.js";
import { projectRbacRepository } from "../src/modules/rbac/rbac.repository.js";
import { createRealtimeGateway } from "../src/modules/realtime/realtime.gateway.js";
import { createMemoryPresenceStore } from "../src/modules/realtime/realtime.presence.js";
import { realtimeServiceRepository } from "../src/modules/realtime/realtime.repository.js";
import { createRealtimeService } from "../src/modules/realtime/realtime.service.js";
import { createDefaultTenantService } from "../src/modules/tenancy/tenant.factory.js";

import type { PresenceMember } from "../src/lib/contracts/realtime.js";
import type { RealtimeGateway } from "../src/modules/realtime/realtime.gateway.js";
import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Socket } from "socket.io-client";

export type TestRole = "owner" | "admin" | "member" | "viewer";

export interface TestActor {
  userId: string;
  email: string;
  token: string;
}

export interface RealtimeTenantFixture {
  organizationId: string;
  projectId: string;
  boardId: string;
  listId: string;
  actors: Record<TestRole, TestActor>;
  userIds: string[];
}

export interface RealtimeTestServer {
  url: string;
  gateway: RealtimeGateway;
  httpServer: HttpServer;
  tenant: Awaited<ReturnType<typeof createDefaultTenantService>>;
  close(): Promise<void>;
}

export function createTestAccessTokens(): AccessTokenService {
  return createAccessTokenService({
    secret: process.env["JWT_ACCESS_SECRET"] ?? "test-access-secret-at-least-32-characters",
  });
}

export async function startRealtimeTestServer(): Promise<RealtimeTestServer> {
  const logger = createLogger({ level: "silent" });
  const app = createApp({ logger });
  const httpServer = createServer(app);

  await new Promise<void>((resolve) => httpServer.listen(0, "127.0.0.1", resolve));

  const address = httpServer.address() as AddressInfo;
  const tenant = await createDefaultTenantService();
  const policy = createRbacPolicy({ logger });
  const service = createRealtimeService({
    repository: realtimeServiceRepository,
    authorizer: createProjectAuthorizer({ repository: projectRbacRepository, policy }),
    presence: createMemoryPresenceStore(),
  });
  const gateway = createRealtimeGateway({
    httpServer,
    tenant,
    service,
    events: domainEvents,
    logger,
    presenceSyncDelayMs: 10,
  });

  return {
    url: `http://127.0.0.1:${address.port}`,
    gateway,
    httpServer,
    tenant,
    close: () => gateway.close(),
  };
}

export async function createRealtimeTenant(
  label: string,
  accessTokens: AccessTokenService,
): Promise<RealtimeTenantFixture> {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const domain = "realtime.test";
  const organization = await prisma.organization.create({
    data: {
      name: `Realtime ${label} ${suffix}`,
      slug: `realtime-${label}-${suffix}`,
      allowedEmailDomains: [domain],
      defaultRole: "member",
    },
  });
  const actors = {} as Record<TestRole, TestActor>;
  const userIds: string[] = [];

  for (const role of ["owner", "admin", "member", "viewer"] as const) {
    const email = `${label}-${role}-${suffix}@${domain}`;
    const user = await prisma.user.create({
      data: { email, name: `${label} ${role}`, emailVerifiedAt: new Date() },
    });

    userIds.push(user.id);
    await prisma.membership.create({
      data: { organizationId: organization.id, userId: user.id, role, status: "active" },
    });
    actors[role] = { userId: user.id, email, token: await accessTokens.sign(user.id) };
  }

  const project = await prisma.project.create({
    data: {
      organizationId: organization.id,
      name: `Realtime project ${label}`,
      key: `RT${Math.floor(Math.random() * 90 + 10)}`,
      createdById: actors.owner.userId,
    },
  });
  const board = await prisma.board.create({
    data: {
      organizationId: organization.id,
      projectId: project.id,
      name: `Realtime board ${label}`,
      createdById: actors.owner.userId,
    },
  });
  const list = await prisma.list.create({
    data: { organizationId: organization.id, boardId: board.id, name: "Todo", position: "i" },
  });

  return {
    organizationId: organization.id,
    projectId: project.id,
    boardId: board.id,
    listId: list.id,
    actors,
    userIds,
  };
}

export async function cleanupRealtimeTenant(fixture: RealtimeTenantFixture): Promise<void> {
  await prisma.organization.deleteMany({ where: { id: fixture.organizationId } });
  await prisma.user.deleteMany({ where: { id: { in: fixture.userIds } } });
}

interface SocketAck {
  ok: boolean;
  code?: string;
  status?: number;
  users?: PresenceMember[];
}

export function connectClient(options: {
  url: string;
  token: string;
  organizationId: string;
  boardId?: string;
}): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(options.url, {
      path: "/socket.io",
      auth: { token: options.token, organizationId: options.organizationId },
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
      timeout: 5_000,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error("The client did not connect within 5 seconds."));
    }, 5_000);

    socket.once("connect_error", (error: Error) => {
      clearTimeout(timer);
      socket.disconnect();
      reject(error);
    });

    socket.once("connect", () => {
      clearTimeout(timer);

      if (!options.boardId) {
        resolve(socket);

        return;
      }

      socket.emit("board.join", { boardId: options.boardId }, (ack: SocketAck) => {
        if (ack.ok) {
          resolve(socket);
        } else {
          socket.disconnect();
          reject(Object.assign(new Error(ack.code ?? "JOIN_FAILED"), { ack }));
        }
      });
    });
  });
}

export function joinBoard(socket: Socket, boardId: string): Promise<SocketAck> {
  return new Promise((resolve) => {
    socket.emit("board.join", { boardId }, (ack: SocketAck) => resolve(ack));
  });
}

export function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 3_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}.`));
    }, timeoutMs);

    function handler(payload: T): void {
      if (!predicate(payload)) {
        return;
      }

      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    }

    socket.on(event, handler);
  });
}
