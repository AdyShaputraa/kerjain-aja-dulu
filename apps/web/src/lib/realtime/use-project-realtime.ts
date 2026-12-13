"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import type { RealtimeConnectionState } from "@/lib/realtime/realtime";

import { getAccessToken, refreshSession } from "@/lib/auth/session";
import { createRealtimeSocket, readSocketErrorCode } from "@/lib/realtime/socket";

export interface UseProjectRealtimeInput {
  projectId: string;
  organizationId: string | undefined;
  enabled?: boolean;
}

export interface ProjectRealtime {
  state: RealtimeConnectionState;
}

/**
 * Subscribes the sprint planning screen to project-scoped events. Sprint
 * changes affect both the sprint board and the backlog, so every event
 * invalidates those query caches.
 */
export function useProjectRealtime(input: UseProjectRealtimeInput): ProjectRealtime {
  const { projectId, organizationId } = input;
  const enabled = input.enabled ?? true;
  const queryClient = useQueryClient();
  const [state, setState] = useState<RealtimeConnectionState>("connecting");
  const socketRef = useRef<ReturnType<typeof createRealtimeSocket> | null>(null);

  useEffect(() => {
    if (!enabled || !organizationId || projectId.length === 0) {
      return;
    }

    const orgId = organizationId;
    const token = getAccessToken();

    if (!token) {
      setState("polling");

      return;
    }

    let closed = false;
    let refreshing = false;
    const socket = createRealtimeSocket({ organizationId: orgId, token });

    socketRef.current = socket;

    socket.on("connect", () => {
      if (closed) {
        return;
      }

      setState("connected");
      socket.emit("project.join", { projectId }, (response) => {
        if (!closed && !response.ok) {
          setState("polling");
        }
      });
    });

    socket.on("disconnect", () => {
      if (!closed) {
        setState("reconnecting");
      }
    });

    socket.on("connect_error", (error) => {
      if (closed) {
        return;
      }

      const code = readSocketErrorCode(error);

      setState("reconnecting");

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

    socket.on("project.event", (envelope) => {
      if (closed || envelope.projectId !== projectId) {
        return;
      }

      void queryClient.invalidateQueries({
        queryKey: ["workspace", "project-sprints", projectId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["workspace", "project-backlog", projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ["workspace", "sprint-board"] });
      void queryClient.invalidateQueries({ queryKey: ["workspace", "sprint-activities"] });
    });

    socket.on("notification.created", () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace", "notifications"] });
    });

    socket.connect();

    return () => {
      closed = true;
      socket.emit("project.leave", { projectId });
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, organizationId, projectId, queryClient]);

  return { state };
}
