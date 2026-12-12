import { searchQuerySchema } from "../../lib/contracts/search.js";

import type { TenantContext } from "../tenancy/tenant-context.js";
import type { SearchService } from "./search.service.js";
import type { Request, Response } from "express";

export interface SearchController {
  search(context: TenantContext, request: Request, response: Response): Promise<void>;
}

export function createSearchController(service: SearchService): SearchController {
  return {
    async search(tenant, request, response) {
      const query = searchQuerySchema.parse(request.query);
      const page = await service.search(tenant, query);

      response.status(200).json(page);
    },
  };
}
