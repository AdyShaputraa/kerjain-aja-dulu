import { boardRoomParamsSchema } from "../../lib/contracts/realtime.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { RealtimeService } from "./realtime.service.js";
import type { Request, Response } from "express";

export interface RealtimeController {
  presence(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createRealtimeController(service: RealtimeService): RealtimeController {
  return {
    async presence(context, request, response) {
      const { boardId } = boardRoomParamsSchema.parse(request.params);
      const users = await service.listPresence(context, boardId);

      response.status(200).json({ users });
    },
  };
}
