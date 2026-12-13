import { parseEnv, webEnvSchema } from "@kad/shared";

export const env = parseEnv(webEnvSchema, {
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_API_URL: process.env["NEXT_PUBLIC_API_URL"],
  NEXT_PUBLIC_S3_ENDPOINT: process.env["NEXT_PUBLIC_S3_ENDPOINT"],
  NEXT_PUBLIC_SENTRY_DSN: process.env["NEXT_PUBLIC_SENTRY_DSN"],
});
