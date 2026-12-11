export const APP_NAME = "Kerjain Aja Dulu";

export const APP_DESCRIPTION = "Open-source project and task management for internal teams.";

export type WorkspaceName = "web" | "api" | "shared" | "ui";

export function workspaceLabel(name: WorkspaceName): string {
  return `${APP_NAME} ${name}`;
}

export {
  formatEnvIssues,
  parseEnv,
  serverEnvSchema,
  webEnvSchema,
  type ServerEnv,
  type WebEnv,
} from "./env.js";
