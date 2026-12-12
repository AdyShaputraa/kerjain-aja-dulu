import { io, type Socket } from "socket.io-client";

import type { PresenceMember } from "../../lib/contracts/realtime.js";

export interface RealtimeSmokeOptions {
  url: string;
  token: string;
  organizationId: string;
  boardId: string;
  connections?: number;
  timeoutMs?: number;
}

export interface RealtimeSmokeResult {
  connections: number;
  connected: number;
  joined: number;
  failures: Array<{ code: string; message: string }>;
  latencyMs: { min: number; average: number; p95: number; max: number } | null;
  durationMs: number;
  heapUsedMb: number;
}

interface SmokeClient {
  socket: Socket;
  startedAt: number;
}

function percentile(values: number[], ratio: number): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1);

  return Math.round(sorted[index] ?? 0);
}

/**
 * Opens N real Socket.IO clients, joins the same board room, and reports
 * connection latency and failures. Used by the smoke script and the
 * 100-connection integration test.
 */
export async function runRealtimeSmoke(
  options: RealtimeSmokeOptions,
): Promise<RealtimeSmokeResult> {
  const connections = options.connections ?? 100;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const startedAt = performance.now();
  const failures: Array<{ code: string; message: string }> = [];
  const latencies: number[] = [];
  let connected = 0;
  let joined = 0;

  const clients: SmokeClient[] = Array.from({ length: connections }, () => ({
    socket: io(options.url, {
      path: "/socket.io",
      auth: { token: options.token, organizationId: options.organizationId },
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
      timeout: timeoutMs,
    }),
    startedAt: performance.now(),
  }));

  await Promise.all(
    clients.map(
      (client) =>
        new Promise<void>((resolve) => {
          let settled = false;

          function finish(code: string | null, message: string): void {
            if (settled) {
              return;
            }

            settled = true;
            clearTimeout(timer);

            if (code !== null) {
              failures.push({ code, message });
            }

            resolve();
          }

          const timer = setTimeout(
            () => finish("TIMEOUT", `The socket did not join within ${timeoutMs} ms.`),
            timeoutMs,
          );

          client.socket.on("connect", () => {
            connected += 1;
            client.socket.emit(
              "board.join",
              { boardId: options.boardId },
              (ack: { ok: boolean; code?: string; users?: PresenceMember[] }) => {
                if (!ack.ok) {
                  finish(ack.code ?? "JOIN_FAILED", "The board join was rejected.");

                  return;
                }

                joined += 1;
                latencies.push(performance.now() - client.startedAt);
                finish(null, "");
              },
            );
          });

          client.socket.on("connect_error", (error: Error) => {
            const data = (error as Error & { data?: { code?: string } }).data;

            finish(data?.code ?? "CONNECT_ERROR", error.message);
          });
        }),
    ),
  );

  for (const client of clients) {
    client.socket.disconnect();
  }

  const average =
    latencies.length > 0
      ? Math.round(latencies.reduce((total, value) => total + value, 0) / latencies.length)
      : null;

  return {
    connections,
    connected,
    joined,
    failures,
    latencyMs:
      average === null
        ? null
        : {
            min: Math.round(Math.min(...latencies)),
            average,
            p95: percentile(latencies, 0.95),
            max: Math.round(Math.max(...latencies)),
          },
    durationMs: Math.round(performance.now() - startedAt),
    heapUsedMb: Math.round((process.memoryUsage().heapUsed / 1024 / 1024) * 10) / 10,
  };
}
