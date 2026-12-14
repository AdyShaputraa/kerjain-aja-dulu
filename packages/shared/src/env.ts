import { z } from "zod";

const optionalUrl = z.preprocess((value) => (value === "" ? undefined : value), z.url().optional());

const optionalString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);

const port = z.coerce.number().int().min(1).max(65535);

const optionalPositiveInt = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : Number(value)),
  z.number().int().positive().optional(),
);

const optionalNonNegativeInt = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : Number(value)),
  z.number().int().min(0).optional(),
);

const optionalRate = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : Number(value)),
  z.number().min(0).max(1).optional(),
);

const corsOrigin = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .every((origin) => z.url().safeParse(origin).success),
    "CORS_ORIGIN must be a comma-separated list of valid URLs",
  );

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: port.default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  APP_URL: z.url(),
  API_PUBLIC_URL: z.url().default("http://localhost:4000"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  CORS_ORIGIN: corsOrigin,
  DATABASE_URL: z.url(),
  DATABASE_CONNECTION_LIMIT: optionalPositiveInt,
  DATABASE_POOL_TIMEOUT: optionalPositiveInt,
  REDIS_URL: z.url(),
  READ_CACHE_SECONDS: optionalNonNegativeInt,
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  TWO_FACTOR_ENCRYPTION_KEY: optionalString,
  SSO_ENCRYPTION_KEY: optionalString,
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  GITHUB_CLIENT_ID: optionalString,
  GITHUB_CLIENT_SECRET: optionalString,
  COOKIE_DOMAIN: optionalString,
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: port.default(1025),
  SMTP_USER: optionalString,
  SMTP_PASSWORD: optionalString,
  SMTP_FROM: z.email().default("noreply@kerjain-aja-dulu.local"),
  SENTRY_DSN: optionalUrl,
  SENTRY_RELEASE: optionalString,
  SENTRY_TRACES_SAMPLE_RATE: optionalRate,
  METRICS_TOKEN: optionalString,
});

export const webEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_API_URL: z.url(),
  NEXT_PUBLIC_S3_ENDPOINT: optionalUrl,
  NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type WebEnv = z.infer<typeof webEnvSchema>;

export function formatEnvIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const key = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `- ${key}: ${issue.message}`;
    })
    .join("\n");
}

export function parseEnv<TSchema extends z.ZodType>(
  schema: TSchema,
  source: Record<string, string | undefined>,
): z.infer<TSchema> {
  const result = schema.safeParse(source);

  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${formatEnvIssues(result.error)}`);
  }

  return result.data;
}
