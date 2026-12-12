import {
  updateUserPreferencesRequestSchema,
  updateUserProfileRequestSchema,
} from "../../lib/contracts/users.js";

import type { UserProfile, UserService } from "./user.service.js";
import type { Request, Response } from "express";

function publicProfile(profile: UserProfile) {
  return {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    locale: profile.locale,
    timezone: profile.timezone,
    emailVerifiedAt: profile.emailVerifiedAt?.toISOString() ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
    preferences: profile.preferences,
  };
}

export interface UserController {
  getProfile(userId: string, response: Response): Promise<void>;
  updateProfile(userId: string, request: Request, response: Response): Promise<void>;
  updatePreferences(userId: string, request: Request, response: Response): Promise<void>;
}

export function createUserController(service: UserService): UserController {
  return {
    async getProfile(userId, response) {
      const user = await service.getProfile(userId);

      response.status(200).json({ user: publicProfile(user) });
    },

    async updateProfile(userId, request, response) {
      const input = updateUserProfileRequestSchema.parse(request.body);
      const user = await service.updateProfile(userId, input);

      response.status(200).json({ user: publicProfile(user) });
    },

    async updatePreferences(userId, request, response) {
      const input = updateUserPreferencesRequestSchema.parse(request.body);
      const user = await service.updatePreferences(userId, input);

      response.status(200).json({ user: publicProfile(user) });
    },
  };
}
