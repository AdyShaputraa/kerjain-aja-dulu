import { OpenAPIRegistry, OpenApiGeneratorV31 } from "@asteasolutions/zod-to-openapi";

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
