import { STATUS_CODES } from "node:http";

import { ZodError } from "zod";

import { AppError, type FieldError } from "./app-error.js";

import type { Request } from "express";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId: string;
  code?: string;
  errors?: FieldError[];
}

function resolveRequestId(request: Request): string {
  const id = (request as Request & { id?: unknown }).id;

  if (typeof id === "string" && id.length > 0) {
    return id;
  }

  if (typeof id === "number") {
    return String(id);
  }

  const header = request.headers["x-request-id"];

  return typeof header === "string" && header.length > 0 ? header : "unknown";
}

function resolveInstance(request: Request): string {
  return request.originalUrl || request.url || "/";
}

export function statusFromError(error: unknown): number {
  if (error instanceof AppError) {
    return error.status;
  }

  if (error instanceof ZodError) {
    return 400;
  }

  if (typeof error === "object" && error !== null) {
    const candidate = error as { status?: unknown; statusCode?: unknown };

    for (const value of [candidate.status, candidate.statusCode]) {
      if (typeof value === "number" && value >= 400 && value < 600) {
        return value;
      }
    }
  }

  return 500;
}

function isMalformedJson(error: unknown): boolean {
  if (!(error instanceof SyntaxError)) {
    return false;
  }

  const status = (error as unknown as { status?: unknown }).status;

  return typeof status === "number" && status === 400;
}

export function toProblemDetails(error: unknown, request: Request): ProblemDetails {
  const requestId = resolveRequestId(request);
  const instance = resolveInstance(request);

  if (error instanceof ZodError) {
    return {
      type: "about:blank",
      title: "Validation Error",
      status: 400,
      detail: "Request validation failed.",
      instance,
      requestId,
      code: "VALIDATION_ERROR",
      errors: error.issues.map((issue) => ({
        path: issue.path.length > 0 ? issue.path.join(".") : "(root)",
        message: issue.message,
      })),
    };
  }

  if (error instanceof AppError && error.status < 500) {
    return {
      type: error.type,
      title: error.title,
      status: error.status,
      detail: error.detail,
      instance,
      requestId,
      ...(error.code ? { code: error.code } : {}),
      ...(error.errors ? { errors: error.errors } : {}),
    };
  }

  if (isMalformedJson(error)) {
    return {
      type: "about:blank",
      title: "Invalid JSON",
      status: 400,
      detail: "Request body contains malformed JSON.",
      instance,
      requestId,
    };
  }

  const status = statusFromError(error);

  if (status >= 400 && status < 500) {
    return {
      type: "about:blank",
      title: STATUS_CODES[status] ?? "Client Error",
      status,
      detail: "The request could not be processed.",
      instance,
      requestId,
    };
  }

  return {
    type: "about:blank",
    title: "Internal Server Error",
    status: 500,
    detail: "An unexpected error occurred.",
    instance,
    requestId,
  };
}
