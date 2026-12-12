import type { Request } from "express";

export function readBearerToken(request: Request): string {
  const header = request.headers.authorization;

  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
}

export function readOrganizationHeader(request: Request): string | undefined {
  const header = request.headers["x-organization-id"];

  return typeof header === "string" && header.length > 0 ? header : undefined;
}
