import { resolve } from "node:path";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

import { boundariesConfig } from "../../../packages/config/eslint.boundaries.mjs";

const repoRoot = resolve(import.meta.dirname, "../../..");

const config = {
  ...boundariesConfig,
  files: ["**/*.ts"],
  languageOptions: {
    ecmaVersion: "latest",
    sourceType: "module",
  },
};

async function lint(relativePath, code) {
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: true,
    overrideConfig: [config],
    ignore: false,
  });
  const [result] = await eslint.lintText(code, {
    filePath: resolve(repoRoot, relativePath),
  });

  return result.messages.filter((message) => message.ruleId === "boundaries/dependencies");
}

describe("backend module boundaries", () => {
  it("rejects controllers importing Prisma directly", async () => {
    const messages = await lint(
      "apps/api/src/modules/system/system.controller.ts",
      'import { prisma } from "../../lib/prisma.js";\n\nexport function handler() {\n  return prisma;\n}\n',
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain("Only repository files may import Prisma");
  });

  it("rejects services importing repositories from another module", async () => {
    const messages = await lint(
      "apps/api/src/modules/system/system.service.ts",
      'import { checkDatabase } from "../health/health.repository.js";\n\nexport function handler() {\n  return checkDatabase;\n}\n',
    );

    expect(messages).toHaveLength(1);
    expect(messages[0].message).toContain(
      "Services may only import repositories from their own module",
    );
  });

  it("allows services importing their own module repository", async () => {
    const messages = await lint(
      "apps/api/src/modules/system/system.service.ts",
      'import { countSystemSettings } from "./system.repository.js";\n\nexport function handler() {\n  return countSystemSettings;\n}\n',
    );

    expect(messages).toEqual([]);
  });

  it("allows repositories importing Prisma", async () => {
    const messages = await lint(
      "apps/api/src/modules/system/system.repository.ts",
      'import { prisma } from "../../lib/prisma.js";\n\nexport function count() {\n  return prisma.systemSetting.count();\n}\n',
    );

    expect(messages).toEqual([]);
  });

  it("rejects cross-module imports that are not explicitly shared", async () => {
    const messages = await lint(
      "apps/api/src/modules/system/system.service.ts",
      'import { getReadiness } from "../health/health.service.js";\n\nexport function handler() {\n  return getReadiness;\n}\n',
    );

    expect(messages).toHaveLength(1);
  });
});
