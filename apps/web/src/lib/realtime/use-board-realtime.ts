"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { fetchBoardPresence, workspaceKeys, type BoardSnapshot } from "@/lib/api/workspace";
import { getAccessToken, refreshSession } from "@/lib/auth/session";
import {
  applyRealtimeEvent,
  createRealtimeDedupe,
  isSnapshotEvent,
  POLLING_INTERVAL_MS,
  PRESENCE_HEARTBEAT_MS,
  RECONNECT_FALLBACK_MS,
  type PresenceUser,
  type RealtimeConnectionState,
} from "@/lib/realtime/realtime";
import { createRealtimeSocket, readSocketErrorCode } from "@/lib/realtime/socket";

export interface UseBoardRealtimeInput {
  boardId: string;
  organizationId: string | undefined;
  enabled?: boolean;
}

export interface BoardRealtime {
  presence: PresenceUser[];
  state: RealtimeConnectionState;
  retry: () => void;
}

export function useBoardRealtime(input: UseBoardRealtimeInput): BoardRealtime {
  const { boardId, organizationId } = input;
  const enabled = input.enabled ?? true;
  const queryClient = useQueryClient();
  const [presence, setPresence] = useState<PresenceUser[]>([]);
  const [state, setState] = useState<RealtimeConnectionState>("connecting");
  const [retryNonce, setRetryNonce] = useState(0);
  const socketRef = useRef<ReturnType<typeof createRealtimeSocket> | null>(null);

  const retry = useCallback(() => {
    setRetryNonce((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !organizationId || boardId.length === 0) {
      return;
    }

    const orgId = organizationId;
    const token = getAccessToken();

    if (!token) {
      setState("polling");

      return;
    }

    let closed = false;
    let joined = false;
    let pollingTimer: ReturnType<typeof setInterval> | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let refreshing = false;
    const dedupe = createRealtimeDedupe();
    const snapshotKey = workspaceKeys.boardSnapshotPrefix(boardId);
    const socket = createRealtimeSocket({ organizationId: orgId, token });

    socketRef.current = socket;

    function stopPolling(): void {
      if (pollingTimer) {
        clearInterval(pollingTimer);
        pollingTimer = null;
      }
    }

    function stopFallback(): void {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    }

    async function poll(): Promise<void> {
      if (closed) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: snapshotKey });

      try {
        const users = await fetchBoardPresence(orgId, boardId);

        if (!closed) {
          setPresence(users);
        }
      } catch {
        // The snapshot query already exposes the error state; keep polling quiet.
      }
    }

    function startPolling(): void {
      if (closed || pollingTimer) {
        return;
      }

      setState("polling");
      void poll();
      pollingTimer = setInterval(() => void poll(), POLLING_INTERVAL_MS);
    }

    function scheduleFallback(): void {
      stopFallback();
      fallbackTimer = setTimeout(() => {
        if (!closed && !socket.connected) {
          startPolling();
        }
      }, RECONNECT_FALLBACK_MS);
    }

    socket.on("connect", () => {
      if (closed) {
        return;
      }

      stopFallback();
      stopPolling();
      setState("connected");
      joined = true;
      socket.emit("board.join", { boardId }, (response) => {
        if (closed) {
          return;
        }

        if (!response.ok) {
          setState("polling");
          startPolling();

          return;
        }

        setPresence(response.users ?? []);
      });

      if (!heartbeatTimer) {
        heartbeatTimer = setInterval(() => {
          if (socket.connected && joined) {
            socket.emit("presence.heartbeat", { boardId });
          }
        }, PRESENCE_HEARTBEAT_MS);
      }
    });

    socket.on("disconnect", () => {
      if (closed) {
        return;
      }

      setState("reconnecting");
      scheduleFallback();
    });

    socket.on("connect_error", (error) => {
      if (closed) {
        return;
      }

      const code = readSocketErrorCode(error);

      setState("reconnecting");
      scheduleFallback();

      if ((code === "UNAUTHENTICATED" || code === "TOKEN_EXPIRED") && !refreshing) {
        refreshing = true;

        void refreshSession()
          .then((refreshed) => {
            if (closed || !refreshed) {
              return;
            }

            const nextToken = getAccessToken();

            if (nextToken) {
              socket.auth = { token: nextToken, organizationId: orgId };
              socket.connect();
            }
          })
          .finally(() => {
            refreshing = false;
          });
      }
    });

    socket.on("auth.expired", () => {
      if (!closed) {
        setState("reconnecting");
      }
    });

    socket.on("presence.sync", (payload) => {
      if (!closed && payload.boardId === boardId) {
        setPresence(payload.users);
      }
    });

    socket.on("board.event", (envelope) => {
      if (closed || envelope.boardId !== boardId || !dedupe.accept(envelope)) {
        return;
      }

      queryClient.setQueriesData<BoardSnapshot>({ queryKey: snapshotKey }, (current) =>
        current ? applyRealtimeEvent(current, envelope) : current,
      );

      if (isSnapshotEvent(envelope.type)) {
        void queryClient.invalidateQueries({ queryKey: snapshotKey });
      }

      if (envelope.type.startsWith("card.")) {
        void queryClient.invalidateQueries({
          queryKey: workspaceKeys.cardDetail(envelope.entityId),
        });
      }
    });

    socket.on("notification.created", () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", "notifications"] });
    });

    socket.connect();

    return () => {
      closed = true;
      joined = false;
      stopFallback();
      stopPolling();

      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      socket.emit("board.leave", { boardId });
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [boardId, enabled, organizationId, queryClient, retryNonce]);

  return { presence, state, retry };
}
