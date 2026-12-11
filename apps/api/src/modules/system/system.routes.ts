import { Router, type Router as ExpressRouter } from "express";

import { getSystemStatusController } from "./system.controller.js";

export const systemRouter: ExpressRouter = Router();

systemRouter.get("/ping", getSystemStatusController);
