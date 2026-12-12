import { Router } from "express";

import { readBearerToken, readOrganizationHeader } from "../../lib/http.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createNotificationController } from "./notification.controller.js";
import { notificationServiceRepository } from "./notification.repository.js";
import { createNotificationService } from "./notification.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { NotificationController } from "./notification.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise:
  Promise<{ controller: NotificationController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const service = createNotificationService({ repository: notificationServiceRepository });

    return { controller: createNotificationController(service), tenant };
  })();

  return servicesPromise;
}

async function contextFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.resolveContext(readBearerToken(request), readOrganizationHeader(request));
}

export function createNotificationRouter(): ExpressRouter {
  const router = Router();

  router.get("/notifications", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.list(context, request, response);
  });

  router.get("/notifications/unread-count", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.unreadCount(context, request, response);
  });

  router.post("/notifications/read-all", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.markAllRead(context, request, response);
  });

  router.post("/notifications/:notificationId/read", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.markRead(context, request, response);
  });

  router.get("/notification-preferences", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.listPreferences(context, request, response);
  });

  router.patch("/notification-preferences", async (request, response) => {
    const { controller } = await getServices();
    const context = await contextFor(request);

    await controller.updatePreferences(context, request, response);
  });

  return router;
}
