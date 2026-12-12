import { apiRequest } from "./client";

export interface PingResponse {
  status: "ok";
  service: "api";
  timestamp: string;
}

export const pingQueryKey = ["system", "ping"] as const;

export function fetchPing(signal?: AbortSignal): Promise<PingResponse> {
  return apiRequest<PingResponse>("/api/v1/ping", { signal });
}
