import { expect, type Page } from "@playwright/test";

export const E2E_ACCOUNT = {
  email: "e2e-owner@kerjain-e2e.local",
  password: "correct horse battery staple",
};

export async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(E2E_ACCOUNT.email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_ACCOUNT.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Ringkasan pekerjaan" })).toBeVisible();
}
