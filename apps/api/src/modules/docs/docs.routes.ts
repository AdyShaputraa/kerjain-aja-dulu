import { Scalar } from "@scalar/express-api-reference";
import { Router, type Router as ExpressRouter } from "express";

import { generateOpenApiDocument } from "./openapi.js";

export const docsRouter: ExpressRouter = Router();

docsRouter.get("/openapi.json", (_request, response) => {
  response.json(generateOpenApiDocument());
});

docsRouter.get(
  "/docs",
  Scalar({
    url: "/api/v1/openapi.json",
    pageTitle: "Kerjain Aja Dulu API",
  }),
);
