import {
  twoFactorDisableRequestSchema,
  twoFactorVerifyRequestSchema,
} from "../../lib/contracts/two-factor.js";

import type { AuthContext } from "../tenancy/tenant.service.js";
import type { TwoFactorService } from "./two-factor.service.js";
import type { Request, Response } from "express";

export interface TwoFactorController {
  status(context: AuthContext, response: Response): Promise<void>;
  enroll(context: AuthContext, response: Response): Promise<void>;
  verify(context: AuthContext, request: Request, response: Response): Promise<void>;
  disable(context: AuthContext, request: Request, response: Response): Promise<void>;
  regenerate(context: AuthContext, request: Request, response: Response): Promise<void>;
}

export function createTwoFactorController(service: TwoFactorService): TwoFactorController {
  return {
    async status(context, response) {
      response.status(200).json({ status: await service.status(context.userId) });
    },

    async enroll(context, response) {
      const enrollment = await service.enroll(context);

      response.status(200).json({ enrollment });
    },

    async verify(context, request, response) {
      const input = twoFactorVerifyRequestSchema.parse(request.body);
      const recoveryCodes = await service.verify(context, input);

      response.status(200).json({ status: "enabled", recoveryCodes });
    },

    async disable(context, request, response) {
      const input = twoFactorDisableRequestSchema.parse(request.body);

      await service.disable(context, input);
      response.status(200).json({ status: "disabled" });
    },

    async regenerate(context, request, response) {
      const input = twoFactorVerifyRequestSchema.parse(request.body);
      const recoveryCodes = await service.regenerateRecoveryCodes(context, input);

      response.status(200).json({ recoveryCodes });
    },
  };
}
