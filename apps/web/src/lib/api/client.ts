import { env } from "@/env";

export interface FieldError {
  path: string;
  message: string;
}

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

export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails, options?: { cause?: unknown }) {
    super(problem.detail.length > 0 ? problem.detail : problem.title, options);
    this.name = "ApiError";
    this.status = problem.status;
    this.problem = problem;
  }

  get requestId(): string {
    return this.problem.requestId;
  }

  get title(): string {
    return this.problem.title;
  }

  get errors(): FieldError[] {
    return this.problem.errors ?? [];
  }

  get isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  requestId?: string;
}

const baseUrl = env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");

function resolveUrl(path: string): string {
  return `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

export function createRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function parseProblem(
  response: Response,
  fallbackRequestId: string,
): Promise<ProblemDetails> {
  const fallback: ProblemDetails = {
    type: "about:blank",
    title: response.statusText.length > 0 ? response.statusText : "Request failed",
    status: response.status,
    detail: response.statusText.length > 0 ? response.statusText : "The request failed.",
    instance: response.url,
    requestId: response.headers.get("X-Request-Id") ?? fallbackRequestId,
  };

  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("json")) {
    return fallback;
  }

  try {
    const body = (await response.json()) as Partial<ProblemDetails>;

    return {
      ...fallback,
      ...body,
      status: typeof body.status === "number" ? body.status : fallback.status,
      requestId:
        typeof body.requestId === "string" && body.requestId.length > 0
          ? body.requestId
          : fallback.requestId,
    };
  } catch {
    return fallback;
  }
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, requestId = createRequestId(), headers: initialHeaders, ...init } = options;
  const headers = new Headers(initialHeaders);

  headers.set("Accept", "application/json, application/problem+json");
  headers.set("X-Request-Id", requestId);

  let requestBody: string | undefined;

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }

  let response: Response;

  try {
    response = await fetch(resolveUrl(path), {
      ...init,
      body: requestBody,
      credentials: init.credentials ?? "include",
      headers,
    });
  } catch (cause) {
    throw new ApiError(
      {
        type: "about:blank",
        title: "Network Error",
        status: 0,
        detail: "Unable to reach the API. Check the connection and try again.",
        instance: path,
        requestId,
      },
      { cause },
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseProblem(response, requestId));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
