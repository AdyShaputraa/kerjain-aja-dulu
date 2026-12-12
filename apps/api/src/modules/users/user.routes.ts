import { Router } from "express";

import { readBearerToken } from "../../lib/http.js";
import { createDefaultTenantService } from "../tenancy/tenant.factory.js";

import { createUserController } from "./user.controller.js";
import { userServiceRepository } from "./user.repository.js";
import { createUserService } from "./user.service.js";

import type { TenantService } from "../tenancy/tenant.service.js";
import type { UserController } from "./user.controller.js";
import type { Request, Router as ExpressRouter } from "express";

let servicesPromise: Promise<{ controller: UserController; tenant: TenantService }> | undefined;

async function getServices() {
  servicesPromise ??= (async () => {
    const tenant = await createDefaultTenantService();
    const service = createUserService({ repository: userServiceRepository });

    return { controller: createUserController(service), tenant };
  })();

  return servicesPromise;
}

async function userIdFor(request: Request) {
  const { tenant } = await getServices();

  return tenant.authenticate(readBearerToken(request));
}

export function createUserRouter(): ExpressRouter {
  const router = Router();

  router.get("/users/me", async (request, response) => {
    const { controller } = await getServices();
    const userId = await userIdFor(request);

    await controller.getProfile(userId, response);
  });

  router.patch("/users/me", async (request, response) => {
    const { controller } = await getServices();
    const userId = await userIdFor(request);

    await controller.updateProfile(userId, request, response);
  });

  router.patch("/users/me/preferences", async (request, response) => {
    const { controller } = await getServices();
    const userId = await userIdFor(request);

    await controller.updatePreferences(userId, request, response);
  });

  return router;
}
