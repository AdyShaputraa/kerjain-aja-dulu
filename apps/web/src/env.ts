import { parseEnv, webEnvSchema } from "@kad/shared";

export const env = parseEnv(webEnvSchema, process.env);
