import { fileURLToPath } from "node:url";

import boundaries from "eslint-plugin-boundaries";

const apiRoot = fileURLToPath(new URL("../../apps/api", import.meta.url));

const sameModule = {
  element: {
    type: "api-module",
    captured: { module: "{{from.element.captured.module}}" },
  },
};

export const boundariesConfig = {
  basePath: apiRoot,
  files: ["src/**/*.ts"],
  plugins: {
    boundaries,
  },
  settings: {
    "import/resolver": {
      typescript: {
        alwaysTryTypes: true,
        noWarnOnMultipleProjects: true,
        project: ["tsconfig.json", "apps/api/tsconfig.json"],
      },
    },
    "boundaries/elements": [
      {
        type: "api-module",
        pattern: "src/modules/*",
        capture: ["module"],
      },
      {
        type: "api-lib",
        pattern: "src/lib",
      },
      {
        type: "api-middleware",
        pattern: "src/middleware",
      },
    ],
    "boundaries/files": [
      { pattern: "**/*.routes.ts", category: "route", exclusive: true },
      { pattern: "**/*.controller.ts", category: "controller", exclusive: true },
      { pattern: "**/*.service.ts", category: "service", exclusive: true },
      { pattern: "**/*.repository.ts", category: "repository", exclusive: true },
      { pattern: "**/src/modules/*/*.ts", category: "support" },
      { pattern: "**/src/lib/prisma.ts", category: "prisma-client" },
    ],
  },
  rules: {
    "boundaries/dependencies": [
      "error",
      {
        default: "disallow",
        policies: [
          {
            from: { element: { type: "api-module" } },
            allow: { to: sameModule },
          },
          {
            from: { element: { type: "api-module" } },
            allow: { to: { element: { type: ["api-lib", "api-middleware"] } } },
          },
          {
            from: { element: { type: "api-module" } },
            allow: {
              to: { element: { type: "api-module", captured: { module: "tenancy" } } },
            },
          },
          {
            from: { element: { type: "api-module" } },
            allow: {
              to: { element: { type: "api-module", captured: { module: "rbac" } } },
            },
          },
          {
            from: { element: { type: "api-module" } },
            allow: {
              to: { element: { type: "api-module", captured: { module: "audit" } } },
            },
          },
          {
            from: {
              element: { type: "api-module", captured: { module: "auth" } },
            },
            allow: {
              to: { element: { type: "api-module", captured: { module: "two-factor" } } },
            },
          },
          {
            from: {
              element: { type: "api-module", captured: { module: "sso" } },
            },
            allow: {
              to: { element: { type: "api-module", captured: { module: "auth" } } },
            },
          },
          {
            from: {
              element: { type: "api-module", captured: { module: "observability" } },
            },
            allow: {
              to: { element: { type: "api-module", captured: { module: "health" } } },
            },
          },
          {
            from: { element: { type: "api-lib" } },
            allow: { to: { element: { type: "api-lib" } } },
          },
          {
            from: { element: { type: "api-middleware" } },
            allow: { to: { element: { type: "api-lib" } } },
          },
          {
            from: {
              file: { categories: ["route", "controller", "service", "support"] },
            },
            disallow: { to: { file: { categories: "prisma-client" } } },
            message: "Only repository files may import Prisma. Move the query into a repository.",
          },
          {
            from: {
              element: { type: "api-module" },
              file: { categories: "service" },
            },
            disallow: {
              to: {
                element: {
                  type: "api-module",
                  captured: { module: "!{{from.element.captured.module}}" },
                },
                file: { categories: "repository" },
              },
            },
            message:
              "Services may only import repositories from their own module. Use the other module's service or public API.",
          },
        ],
      },
    ],
  },
};
