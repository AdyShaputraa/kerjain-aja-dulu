import { APP_NAME, workspaceLabel } from "@kad/shared";

import "./env.js";

export const apiName = workspaceLabel("api");

export function main(): void {
  console.log(`${APP_NAME} API workspace is ready.`);
}

main();
