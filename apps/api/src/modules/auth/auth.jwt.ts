import { jwtVerify, SignJWT } from "jose";

import { ACCESS_TOKEN_TTL_SECONDS } from "../../lib/contracts/auth.js";

export interface AccessTokenService {
  readonly ttlSeconds: number;
  sign(userId: string): Promise<string>;
  verify(token: string): Promise<string | null>;
}

export interface AccessTokenOptions {
  secret: string;
  ttlSeconds?: number;
}

export function createAccessTokenService(options: AccessTokenOptions): AccessTokenService {
  const key = new TextEncoder().encode(options.secret);
  const ttlSeconds = options.ttlSeconds ?? ACCESS_TOKEN_TTL_SECONDS;

  return {
    ttlSeconds,

    async sign(userId: string): Promise<string> {
      return new SignJWT({ token_use: "access" })
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setSubject(userId)
        .setIssuedAt()
        .setExpirationTime(`${ttlSeconds}s`)
        .sign(key);
    },

    async verify(token: string): Promise<string | null> {
      try {
        const { payload } = await jwtVerify(token, key, {
          algorithms: ["HS256"],
          typ: "JWT",
        });

        if (payload["token_use"] !== "access" || typeof payload.sub !== "string") {
          return null;
        }

        return payload.sub;
      } catch {
        return null;
      }
    },
  };
}
