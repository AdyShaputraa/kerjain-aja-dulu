"use client";

import { io, type Socket } from "socket.io-client";

import type { PresenceUser, ProjectRealtimeEnvelope, RealtimeEnvelope } from "./realtime";

import { env } from "@/env";

interface ServerToClientEvents {
  "socket.connected": (payload: { userId: string; organizationId: string }) => void;
  "board.joined": (payload: { boardId: string; users: PresenceUser[] }) => void;
  "board.left": (payload: { boardId: string }) => void;
  "board.event": (envelope: RealtimeEnvelope) => void;
  "project.joined": (payload: { projectId: string }) => void;
  "project.left": (payload: { projectId: string }) => void;
  "project.event": (envelope: ProjectRealtimeEnvelope) => void;
  "presence.sync": (payload: { boardId: string; users: PresenceUser[] }) => void;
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
  "board.join": (
    payload: { boardId: string },
    ack?: (response: { ok: boolean; code?: string; users?: PresenceUser[] }) => void,
  ) => void;
  "board.leave": (payload: { boardId: string }) => void;
  "project.join": (
    payload: { projectId: string },
    ack?: (response: { ok: boolean; code?: string }) => void,
  ) => void;
  "project.leave": (payload: { projectId: string }) => void;
  "presence.heartbeat": (payload: { boardId: string }) => void;
}

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface CreateRealtimeSocketInput {
  organizationId: string;
  token: string;
}

export function readSocketErrorCode(error: Error): string | null {
  const data = (error as Error & { data?: { code?: unknown } }).data;

  return typeof data?.code === "string" ? data.code : null;
}

export function createRealtimeSocket(input: CreateRealtimeSocketInput): RealtimeSocket {
  return io(env.NEXT_PUBLIC_API_URL, {
    path: "/socket.io",
    auth: { token: input.token, organizationId: input.organizationId },
    autoConnect: false,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5_000,
    randomizationFactor: 0.5,
    timeout: 8_000,
  });
}
