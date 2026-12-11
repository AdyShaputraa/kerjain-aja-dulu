import express, { type NextFunction, type Request, type Response } from "express";

import { systemRouter } from "./modules/system/system.routes.js";

function statusFromError(error: unknown): number {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;

    if (typeof status === "number" && status >= 400 && status < 600) {
      return status;
    }
  }

  return 500;
}

export function createApp(): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/v1", systemRouter);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Not Found" });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = statusFromError(error);
    const message = error instanceof Error ? error.message : "Internal Server Error";

    res.status(status).json({ error: status >= 500 ? "Internal Server Error" : message });
  });

  return app;
}
