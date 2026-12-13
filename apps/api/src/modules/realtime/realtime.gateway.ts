import { decodeJwt } from "jose";
import { Server } from "socket.io";
import { ZodError } from "zod";

import { AppError } from "../../lib/app-error.js";
import { boardRoomRequestSchema, projectRoomRequestSchema } from "../../lib/contracts/realtime.js";
import { z } from "../../lib/zod.js";

import {
  mapDomainEventToProjectRealtimeEvent,
  mapDomainEventToRealtimeEvent,
} from "./realtime.broadcast.js";

import type { PresenceMember, ProjectRealTimeEnvelope } from "../../lib/contracts/realtime.js";
import type { DomainEvent, DomainEventBus } from "../../lib/domain-events.js";
import type { TenantService } from "../tenancy/tenant.service.js";
import type { RealtimeService } from "./realtime.service.js";
import type { Server as HttpServer } from "node:http";
import type { Logger } from "pino";
import type { ServerOptions } from "socket.io";

interface InterServerEvents {
  [key: string]: never;
}

interface SocketData {
  context: Awaited<ReturnType<TenantService["resolveContext"]>>;
  tokenExpiresAt: number | null;
  boards: Set<string>;
  projects: Set<string>;
}

interface BoardAck {
  ok: boolean;
  code?: string;
  status?: number;
  users?: PresenceMember[];
}

interface ServerToClientEvents {
  "socket.connected": (payload: { userId: string; organizationId: string }) => void;
  "socket.disconnected": (payload: { userId: string }) => void;
  "board.joined": (payload: { boardId: string; users: PresenceMember[] }) => void;
  "board.left": (payload: { boardId: string }) => void;
  "board.event": (envelope: ReturnType<typeof mapDomainEventToRealtimeEvent>) => void;
  "project.joined": (payload: { projectId: string }) => void;
  "project.left": (payload: { projectId: string }) => void;
  "project.event": (envelope: ProjectRealTimeEnvelope) => void;
  "presence.sync": (payload: { boardId: string; users: PresenceMember[] }) => void;
  "notification.created": (payload: {
    id: string;
    type: "notification.created";
    userId: string;
    version: string;
    payload: Record<string, unknown>;
  }) => void;
  "auth.expired": () => void;
}

interface ClientToServerEvents {
  "board.join": (payload: unknown, ack?: (response: BoardAck) => void) => void;
  "board.leave": (payload: unknown, ack?: (response: BoardAck) => void) => void;
  "project.join": (payload: unknown, ack?: (response: BoardAck) => void) => void;
  "project.leave": (payload: unknown, ack?: (response: BoardAck) => void) => void;
  "presence.heartbeat": (payload: unknown, ack?: (response: BoardAck) => void) => void;
}

const handshakeSchema = z.object({
  token: z.string().min(1),
  organizationId: z.uuid("Organization id must be a valid UUID."),
});

export interface RealtimeGatewayOptions {
  httpServer: HttpServer;
  tenant: TenantService;
  service: RealtimeService;
  events?: DomainEventBus;
  logger?: Pick<Logger, "info" | "warn" | "error">;
  adapter?: ServerOptions["adapter"];
  corsOrigins?: string[];
  presenceSyncDelayMs?: number;
}

export interface RealtimeGateway {
  io: Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
  close(): Promise<void>;
}

export const BOARD_ROOM_PREFIX = "board:";
export const PROJECT_ROOM_PREFIX = "project:";
export const USER_ROOM_PREFIX = "user:";

export function boardRoom(boardId: string): string {
  return `${BOARD_ROOM_PREFIX}${boardId}`;
}

export function projectRoom(projectId: string): string {
  return `${PROJECT_ROOM_PREFIX}${projectId}`;
}

export function userRoom(userId: string): string {
  return `${USER_ROOM_PREFIX}${userId}`;
}

function tokenExpiry(token: string): number | null {
  try {
    const { exp } = decodeJwt(token);

    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

function socketError(error: unknown): Error & { data?: { code: string; status: number } } {
  if (error instanceof AppError) {
    const authError = new Error(error.code ?? "UNAUTHENTICATED") as Error & {
      data?: { code: string; status: number };
    };

    authError.data = { code: error.code ?? "UNAUTHENTICATED", status: error.status };

    return authError;
  }

  if (error instanceof ZodError) {
    const validationError = new Error("VALIDATION_ERROR") as Error & {
      data?: { code: string; status: number };
    };

    validationError.data = { code: "VALIDATION_ERROR", status: 400 };

    return validationError;
  }

  const authError = new Error("UNAUTHENTICATED") as Error & {
    data?: { code: string; status: number };
  };

  authError.data = { code: "UNAUTHENTICATED", status: 401 };

  return authError;
}

function ackError(error: unknown): BoardAck {
  if (error instanceof AppError) {
    return { ok: false, code: error.code ?? "FORBIDDEN", status: error.status };
  }

  if (error instanceof ZodError) {
    return { ok: false, code: "VALIDATION_ERROR", status: 400 };
  }

  return { ok: false, code: "INTERNAL_ERROR", status: 500 };
}

export function createRealtimeGateway(options: RealtimeGatewayOptions): RealtimeGateway {
  const logger = options.logger;
  const presenceSyncDelayMs = options.presenceSyncDelayMs ?? 100;
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    options.httpServer,
    {
      path: "/socket.io",
      serveClient: false,
      cors: {
        origin: options.corsOrigins && options.corsOrigins.length > 0 ? options.corsOrigins : true,
        credentials: true,
      },
      ...(options.adapter ? { adapter: options.adapter } : {}),
    },
  );

  const presenceTimers = new Map<string, NodeJS.Timeout>();
  const pendingPresence = new Map<string, PresenceMember[]>();
  const expiryTimers = new Map<string, NodeJS.Timeout>();

  function queuePresenceSync(boardId: string, users: PresenceMember[]): void {
    pendingPresence.set(boardId, users);

    if (presenceTimers.has(boardId)) {
      return;
    }

    const timer = setTimeout(() => {
      presenceTimers.delete(boardId);

      const snapshot = pendingPresence.get(boardId);

      pendingPresence.delete(boardId);

      if (snapshot) {
        io.to(boardRoom(boardId)).emit("presence.sync", { boardId, users: snapshot });
      }
    }, presenceSyncDelayMs);

    timer.unref?.();
    presenceTimers.set(boardId, timer);
  }

  io.use(async (socket, next) => {
    try {
      const { token, organizationId } = handshakeSchema.parse(socket.handshake.auth);
      const context = await options.tenant.resolveContext(token, organizationId);

      socket.data.context = context;
      socket.data.boards = new Set<string>();
      socket.data.projects = new Set<string>();
      socket.data.tokenExpiresAt = tokenExpiry(token);
      next();
    } catch (error) {
      logger?.warn(
        { event: "realtime.handshake_rejected", socketId: socket.id },
        "Rejected an unauthenticated Socket.IO connection",
      );
      next(socketError(error));
    }
  });

  io.on("connection", (socket) => {
    const context = socket.data.context;

    void socket.join(userRoom(context.userId));
    socket.emit("socket.connected", {
      userId: context.userId,
      organizationId: context.organizationId,
    });
    logger?.info(
      {
        event: "socket.connected",
        socketId: socket.id,
        userId: context.userId,
        organizationId: context.organizationId,
      },
      "Socket connected",
    );

    if (socket.data.tokenExpiresAt !== null) {
      const delay = socket.data.tokenExpiresAt - Date.now();

      if (delay <= 0) {
        socket.emit("auth.expired");
        socket.disconnect(true);
      } else {
        const timer = setTimeout(
          () => {
            socket.emit("auth.expired");
            socket.disconnect(true);
          },
          Math.min(delay, 2_147_483_647),
        );

        timer.unref?.();
        expiryTimers.set(socket.id, timer);
      }
    }

    socket.on("board.join", async (payload, ack) => {
      try {
        const { boardId } = boardRoomRequestSchema.parse(payload);

        if (socket.data.boards.has(boardId)) {
          const users = await options.service.listPresence(context, boardId);

          ack?.({ ok: true, users });

          return;
        }

        const snapshot = await options.service.join(context, boardId);

        await socket.join(boardRoom(boardId));
        socket.data.boards.add(boardId);
        socket.emit("board.joined", { boardId, users: snapshot.users });
        queuePresenceSync(boardId, snapshot.users);
        ack?.({ ok: true, users: snapshot.users });
        logger?.info(
          { event: "board.joined", boardId, userId: context.userId },
          "Socket joined a board room",
        );
      } catch (error) {
        ack?.(ackError(error));
      }
    });

    socket.on("board.leave", async (payload, ack) => {
      try {
        const { boardId } = boardRoomRequestSchema.parse(payload);

        if (!socket.data.boards.delete(boardId)) {
          ack?.({ ok: true });

          return;
        }

        const snapshot = await options.service.leave(context, boardId);

        await socket.leave(boardRoom(boardId));
        socket.emit("board.left", { boardId });
        queuePresenceSync(boardId, snapshot.users);
        ack?.({ ok: true, users: snapshot.users });
      } catch (error) {
        ack?.(ackError(error));
      }
    });

    socket.on("project.join", async (payload, ack) => {
      try {
        const { projectId } = projectRoomRequestSchema.parse(payload);

        await options.service.authorizeProject(context, projectId);
        await socket.join(projectRoom(projectId));
        socket.data.projects.add(projectId);
        socket.emit("project.joined", { projectId });
        ack?.({ ok: true });
      } catch (error) {
        ack?.(ackError(error));
      }
    });

    socket.on("project.leave", async (payload, ack) => {
      try {
        const { projectId } = projectRoomRequestSchema.parse(payload);

        socket.data.projects.delete(projectId);
        await socket.leave(projectRoom(projectId));
        socket.emit("project.left", { projectId });
        ack?.({ ok: true });
      } catch (error) {
        ack?.(ackError(error));
      }
    });

    socket.on("presence.heartbeat", async (payload, ack) => {
      try {
        const { boardId } = boardRoomRequestSchema.parse(payload);

        if (socket.data.boards.has(boardId)) {
          await options.service.heartbeat(context, boardId);
        }

        ack?.({ ok: true });
      } catch (error) {
        ack?.(ackError(error));
      }
    });

    socket.on("disconnect", (reason) => {
      const timer = expiryTimers.get(socket.id);

      if (timer) {
        clearTimeout(timer);
        expiryTimers.delete(socket.id);
      }

      logger?.info(
        {
          event: "socket.disconnected",
          socketId: socket.id,
          userId: context.userId,
          organizationId: context.organizationId,
          reason,
        },
        "Socket disconnected",
      );

      const boards = [...socket.data.boards];

      socket.data.boards.clear();
      socket.data.projects.clear();

      void Promise.all(
        boards.map(async (boardId) => {
          const snapshot = await options.service.removePresence(context, boardId);

          queuePresenceSync(boardId, snapshot.users);
        }),
      ).catch((error: unknown) => {
        logger?.warn(
          { event: "realtime.presence_cleanup_failed", userId: context.userId, err: error },
          "Failed to clean up board presence",
        );
      });
    });
  });

  const unsubscribers = [
    options.events?.subscribe("list.created", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("list.updated", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("list.moved", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("list.archived", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.created", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.updated", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.moved", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.deleted", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.sprint_changed", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.backlog_reordered", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("card.custom_field_changed", (event) => broadcastBoardEvent(event)),
    options.events?.subscribe("sprint.created", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("sprint.updated", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("sprint.deleted", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("sprint.started", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("sprint.completed", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("card.sprint_changed", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("card.backlog_reordered", (event) => broadcastProjectEvent(event)),
    options.events?.subscribe("notification.created", (event) => {
      const userId = event.payload["userId"];

      if (typeof userId !== "string" || userId.length === 0) {
        return;
      }

      io.to(userRoom(userId)).emit("notification.created", {
        id: event.id,
        type: "notification.created",
        userId,
        version: event.occurredAt,
        payload: event.payload,
      });
    }),
  ].filter((unsubscribe): unsubscribe is () => void => typeof unsubscribe === "function");

  function broadcastBoardEvent(event: DomainEvent) {
    const envelope = mapDomainEventToRealtimeEvent(event);

    if (envelope === null) {
      return;
    }

    io.to(boardRoom(envelope.boardId)).emit("board.event", envelope);
  }

  function broadcastProjectEvent(event: DomainEvent) {
    const envelope = mapDomainEventToProjectRealtimeEvent(event);

    if (envelope === null) {
      return;
    }

    io.to(projectRoom(envelope.projectId)).emit("project.event", envelope);
  }

  async function close(): Promise<void> {
    for (const unsubscribe of unsubscribers) {
      unsubscribe();
    }

    for (const timer of presenceTimers.values()) {
      clearTimeout(timer);
    }

    for (const timer of expiryTimers.values()) {
      clearTimeout(timer);
    }

    presenceTimers.clear();
    expiryTimers.clear();
    pendingPresence.clear();

    await io.close();
  }

  return { io, close };
}
