import { Router } from "express";

import { domainEvents } from "../../lib/domain-events.js";
import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { logger as defaultLogger } from "../../lib/logger.js";
import { createProjectAuthorizer } from "../rbac/project-authorization.js";
import { createRbacPolicy } from "../rbac/rbac.policy.js";
import { projectRbacRepository } from "../rbac/rbac.repository.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createReportsController } from "./reports.controller.js";
import { reportsServiceRepository } from "./reports.repository.js";
import { createReportsService } from "./reports.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { ReportsController } from "./reports.controller.js";
import type { ReportsService } from "./reports.service.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  | Promise<{ service: ReportsService; controller: ReportsController; tenant: TenantService }>
  | undefined;
let subscribed = false;

function stringPayload(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const policy = createRbacPolicy({ logger: defaultLogger });
    const service = createReportsService({
      repository: reportsServiceRepository,
      authorizer: createProjectAuthorizer({
        repository: projectRbacRepository,
        policy,
      }),
    });

    if (!subscribed) {
      subscribed = true;

      for (const name of ["card.created", "card.updated", "card.moved", "card.deleted"] as const) {
        domainEvents.subscribe(name, (event) => {
          const projectId = stringPayload(event.payload["projectId"]);

          if (projectId) {
            service.invalidateProject(projectId);
          }
        });
      }

      domainEvents.subscribe("sprint.started", async (event) => {
        const sprintId = stringPayload(event.payload["sprintId"]);
        const projectId = stringPayload(event.payload["projectId"]);

        if (sprintId) {
          await service.snapshotSprint(event.organizationId, sprintId);
        }

        if (projectId) {
          service.invalidateProject(projectId);
        }
      });

      domainEvents.subscribe("sprint.completed", async (event) => {
        const sprintId = stringPayload(event.payload["sprintId"]);
        const projectId = stringPayload(event.payload["projectId"]);

        if (sprintId) {
          await service.snapshotSprint(event.organizationId, sprintId);
        }

        if (projectId) {
          service.invalidateProject(projectId);
        }
      });
    }

    return { service, controller: createReportsController(service), tenant };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createReportsRouter(): ExpressRouter {
  const router = Router();

  router.get("/projects/:projectId/reports/summary", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.summary(context, request, response);
  });

  router.get("/projects/:projectId/reports/workload", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.workload(context, request, response);
  });

  router.get("/projects/:projectId/reports/burndown", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.burndown(context, request, response);
  });

  router.get("/projects/:projectId/reports/throughput", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.throughput(context, request, response);
  });

  return router;
}

export { getServices as getReportsServices };
