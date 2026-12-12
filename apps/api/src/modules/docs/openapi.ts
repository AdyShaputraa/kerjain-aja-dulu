import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";

import {
  loginRequestSchema,
  loginResponseSchema,
  meResponseSchema,
  refreshResponseSchema,
  registerRequestSchema,
  registerResponseSchema,
  resendVerificationRequestSchema,
  resendVerificationResponseSchema,
  verifyEmailRequestSchema,
  verifyEmailResponseSchema,
} from "../../lib/contracts/auth.js";

import {
  livenessSchema,
  problemDetailsSchema,
  readinessSchema,
  systemStatusSchema,
} from "./openapi.schemas.js";

import type { OpenAPIObject } from "openapi3-ts/oas31";

const registry = new OpenAPIRegistry();

const systemStatus = registry.register("SystemStatus", systemStatusSchema);
const liveness = registry.register("Liveness", livenessSchema);
const readiness = registry.register("Readiness", readinessSchema);
const problemDetails = registry.register("ProblemDetails", problemDetailsSchema);
const registerRequest = registry.register("RegisterRequest", registerRequestSchema);
const registerResponse = registry.register("RegisterResponse", registerResponseSchema);
const verifyEmailRequest = registry.register("VerifyEmailRequest", verifyEmailRequestSchema);
const verifyEmailResponse = registry.register("VerifyEmailResponse", verifyEmailResponseSchema);
const resendVerificationRequest = registry.register(
  "ResendVerificationRequest",
  resendVerificationRequestSchema,
);
const resendVerificationResponse = registry.register(
  "ResendVerificationResponse",
  resendVerificationResponseSchema,
);
const loginRequest = registry.register("LoginRequest", loginRequestSchema);
const loginResponse = registry.register("LoginResponse", loginResponseSchema);
const meResponse = registry.register("MeResponse", meResponseSchema);
const refreshResponse = registry.register("RefreshResponse", refreshResponseSchema);

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

const problemContent = {
  "application/problem+json": {
    schema: problemDetails,
  },
};

registry.registerPath({
  method: "get",
  path: "/health",
  tags: ["Health"],
  summary: "Liveness probe",
  responses: {
    200: {
      description: "The API process is running.",
      content: {
        "application/json": { schema: liveness },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/ready",
  tags: ["Health"],
  summary: "Readiness probe",
  description: "Reports PostgreSQL and Redis connectivity.",
  responses: {
    200: {
      description: "Every dependency is available.",
      content: {
        "application/json": { schema: readiness },
      },
    },
    503: {
      description: "At least one dependency is unavailable.",
      content: {
        "application/json": { schema: readiness },
      },
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/ping",
  tags: ["System"],
  summary: "Ping the API",
  responses: {
    200: {
      description: "The API responds with its status.",
      content: {
        "application/json": { schema: systemStatus },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    401: {
      description: "Authentication is required.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/register",
  tags: ["Auth"],
  summary: "Register with an allowed email domain",
  description:
    "Creates an unverified account and sends a single-use verification email. Self-registration is limited to domains allowed by an organization.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: registerRequest,
        },
      },
    },
  },
  responses: {
    201: {
      description: "The account was created and a verification email was sent.",
      content: {
        "application/json": { schema: registerResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    403: {
      description: "The email domain is not allowed to register.",
      content: problemContent,
    },
    409: {
      description: "An account with this email already exists.",
      content: problemContent,
    },
    502: {
      description: "The verification email could not be delivered.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/verify-email",
  tags: ["Auth"],
  summary: "Verify an email address",
  description: "Consumes a single-use verification token and activates the invited membership.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: verifyEmailRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The email address is verified.",
      content: {
        "application/json": { schema: verifyEmailResponse },
      },
    },
    400: {
      description: "The token is invalid, expired, or already used.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/resend-verification",
  tags: ["Auth"],
  summary: "Resend the verification email",
  description:
    "Always responds with 202 to avoid exposing whether an account exists or is already verified.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: resendVerificationRequest,
        },
      },
    },
  },
  responses: {
    202: {
      description: "The request was accepted. An email is sent only for unverified accounts.",
      content: {
        "application/json": { schema: resendVerificationResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/login",
  tags: ["Auth"],
  summary: "Log in with email and password",
  description:
    "Returns a 15 minute access token and sets a 30 day httpOnly refresh cookie. Failed logins use a generic 401 to avoid account enumeration.",
  request: {
    body: {
      content: {
        "application/json": {
          schema: loginRequest,
        },
      },
    },
  },
  responses: {
    200: {
      description: "The credentials are valid.",
      headers: {
        "Set-Cookie": {
          description: "Refresh token cookie (httpOnly, SameSite=Lax).",
          schema: { type: "string" },
        },
      },
      content: {
        "application/json": { schema: loginResponse },
      },
    },
    400: {
      description: "The request failed validation.",
      content: problemContent,
    },
    401: {
      description: "The email or password is invalid.",
      content: problemContent,
    },
    403: {
      description: "The email address has not been verified.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate the refresh token",
  description:
    "Consumes the refresh cookie, revokes the old token, issues a new access token, and sets a new refresh cookie. Reusing a rotated token revokes the whole token family.",
  responses: {
    200: {
      description: "The refresh token was rotated.",
      headers: {
        "Set-Cookie": {
          description: "Rotated refresh token cookie (httpOnly, SameSite=Lax).",
          schema: { type: "string" },
        },
      },
      content: {
        "application/json": { schema: refreshResponse },
      },
    },
    401: {
      description: "The refresh token is missing, invalid, expired, or reused.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/v1/auth/logout",
  tags: ["Auth"],
  summary: "Log out the current session",
  description:
    "Revokes the refresh token family from the cookie and always responds with 204, even without a valid cookie.",
  responses: {
    204: {
      description: "The session was cleared.",
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/v1/auth/me",
  tags: ["Auth"],
  summary: "Read the current user",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "The authenticated user and active memberships.",
      content: {
        "application/json": { schema: meResponse },
      },
    },
    401: {
      description: "The access token is missing or invalid.",
      content: problemContent,
    },
    500: {
      description: "An unexpected error occurred.",
      content: problemContent,
    },
  },
});

export function generateOpenApiDocument(): OpenAPIObject {
  const generator = new OpenApiGeneratorV31(registry.definitions);

  return generator.generateDocument({
    openapi: "3.1.0",
    info: {
      title: "Kerjain Aja Dulu API",
      version: "0.0.0",
      description:
        "Internal collaboration API. Errors follow RFC 7807 and use application/problem+json.",
    },
    servers: [{ url: "/" }],
  });
}
