import { prisma } from "../../lib/prisma.js";

export async function countSystemSettings(): Promise<number> {
  return prisma.systemSetting.count();
}
