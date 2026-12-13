import { expect, test } from "@playwright/test";

import { E2E_ACCOUNT, login } from "../fixtures";

function uniqueToken(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1_000_000).toString(36)}`;
}

test.describe("critical user journeys", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("creates a project, board, list, and card, then moves, comments, and searches", async ({
    page,
  }) => {
    test.slow();

    const token = uniqueToken();
    const projectName = `E2E Project ${token}`;
    const projectKey = `E${token.slice(-5)}`.toUpperCase();
    const boardName = `E2E Board ${token}`;
    const cardTitle = `E2E Card ${token}`;
    const comment = `Komentar E2E ${token}`;

    await page.goto("/projects");
    await expect(page.getByRole("heading", { name: "Proyek", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Proyek baru", exact: true }).click();
    await page.locator("#project-name").fill(projectName);
    await page.locator("#project-key").fill(projectKey);
    await page.getByRole("button", { name: "Buat proyek", exact: true }).click();

    const projectLink = page.getByRole("link", { name: `Buka proyek ${projectName}` });

    await expect(projectLink).toBeVisible();
    await projectLink.click();
    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: projectName, exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Board baru", exact: true }).click();
    await page.locator("#board-name").fill(boardName);
    await page.getByRole("button", { name: "Buat board", exact: true }).click();

    const boardLink = page.getByRole("link", { name: `Buka board ${boardName}` });

    await expect(boardLink).toBeVisible();
    await boardLink.click();
    await expect(page).toHaveURL(/\/boards\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: boardName, exact: true })).toBeVisible();

    for (const listName of ["Backlog", "Done"]) {
      await page.getByRole("button", { name: "Tambah list", exact: true }).click();
      await page.locator("#new-list-name").fill(listName);
      await page.getByRole("button", { name: "Buat list", exact: true }).click();
      await expect(page.getByRole("heading", { name: listName, exact: true })).toBeVisible();
    }

    const backlog = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Backlog", exact: true }) });

    await backlog.getByRole("button", { name: "Tambah card", exact: true }).click();
    await backlog.getByPlaceholder("Tulis judul card").fill(cardTitle);
    await backlog.getByRole("button", { name: "Simpan card", exact: true }).click();
    await expect(backlog.getByText(cardTitle, { exact: true })).toBeVisible();

    await backlog.locator("[data-card-id]").filter({ hasText: cardTitle }).focus();
    await page.keyboard.press("m");
    await expect(page.getByText(/^Pindah .+ posisi \d+/)).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");

    const done = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Done", exact: true }) });

    await expect(done.getByText(cardTitle, { exact: true })).toBeVisible();

    await done.getByRole("button", { name: `Buka card ${cardTitle}`, exact: true }).click();

    const dialog = page.getByRole("dialog");

    await expect(dialog.getByRole("heading", { name: "Detail card", exact: true })).toBeVisible();
    await dialog.locator("#comment-composer").fill(comment);
    await dialog.getByRole("button", { name: "Kirim komentar", exact: true }).click();
    await expect(dialog.locator("p").filter({ hasText: comment })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.keyboard.press("Control+k");

    const searchDialog = page.getByRole("dialog");
    const searchInput = searchDialog.getByRole("combobox", { name: "Kata kunci pencarian" });

    await searchInput.fill(token);
    await expect(
      searchDialog
        .getByRole("group", { name: "Card", exact: true })
        .getByRole("option")
        .filter({ hasText: cardTitle }),
    ).toBeVisible();

    await searchInput.fill(projectName);
    await expect(
      searchDialog
        .getByRole("group", { name: "Project", exact: true })
        .getByRole("option")
        .filter({ hasText: projectName }),
    ).toBeVisible();
    await searchDialog
      .getByRole("group", { name: "Project", exact: true })
      .getByRole("option")
      .filter({ hasText: projectName })
      .click();

    await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
  });
});

test.describe("authentication", () => {
  test("shows a generic error for invalid credentials", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(E2E_ACCOUNT.email);
    await page.getByLabel("Password", { exact: true }).fill("wrong password value");
    await page.getByRole("button", { name: "Masuk", exact: true }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: "Email atau password salah." }),
    ).toBeVisible();
  });
});
