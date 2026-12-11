export interface SystemStatus {
  status: "ok";
  service: "api";
  timestamp: string;
}

export function getSystemStatus(): SystemStatus {
  return {
    status: "ok",
    service: "api",
    timestamp: new Date().toISOString(),
  };
}
