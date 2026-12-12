import {
  registerRequestSchema,
  resendVerificationRequestSchema,
  verifyEmailRequestSchema,
} from "../../lib/contracts/auth.js";

import type { AuthService } from "./auth.service.js";
import type { Request, Response } from "express";

export interface AuthController {
  register(request: Request, response: Response): Promise<void>;
  verifyEmail(request: Request, response: Response): Promise<void>;
  resendVerification(request: Request, response: Response): Promise<void>;
}

export function createAuthController(service: AuthService): AuthController {
  return {
    async register(request: Request, response: Response): Promise<void> {
      const input = registerRequestSchema.parse(request.body);
      const result = await service.register(input);

      response.status(201).json(result);
    },

    async verifyEmail(request: Request, response: Response): Promise<void> {
      const input = verifyEmailRequestSchema.parse(request.body);
      const result = await service.verifyEmail(input);

      response.status(200).json(result);
    },

    async resendVerification(request: Request, response: Response): Promise<void> {
      const input = resendVerificationRequestSchema.parse(request.body);
      const result = await service.resendVerification(input);

      response.status(202).json(result);
    },
  };
}
