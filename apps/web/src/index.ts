import { APP_NAME } from "@kad/shared";
import { UI_PACKAGE_NAME } from "@kad/ui";

import "./env.js";

export const webName = `${APP_NAME} web`;
export const uiPackage = UI_PACKAGE_NAME;

console.log(`${webName} (${uiPackage}) is ready.`);
