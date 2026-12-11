import { parseEnv, serverEnvSchema } from "@kad/shared";

export const env = parseEnv(serverEnvSchema, process.env);
