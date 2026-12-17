import { test, expect } from "@playwright/test";

test("Chatter renders its login screen and validates input", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Wapas aa gaye?" })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.locator('input[name="password"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Andar aao" })).toBeVisible();

  await page.getByRole("button", { name: "Account banao" }).click();
  await expect(page.getByRole("heading", { name: "Apna account banao" })).toBeVisible();
  await expect(page.getByLabel("Display name")).toBeVisible();
  await expect(page.getByLabel("Username")).toBeVisible();

  await page.getByRole("button", { name: "Andar aao" }).click();
  await expect(page.getByRole("heading", { name: "Wapas aa gaye?" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("test accounts can authenticate when CI credentials are configured", async ({ browser }) => {
  test.skip(!process.env.TEST_USER_A_EMAIL || !process.env.TEST_USER_A_PASSWORD ||
            !process.env.TEST_USER_B_EMAIL || !process.env.TEST_USER_B_PASSWORD,
            "Set the four TEST_USER_* GitHub Actions secrets to enable account tests.");

  for (const suffix of ["A", "B"] as const) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const email = process.env[`TEST_USER_${suffix}_EMAIL`]!;
    const password = process.env[`TEST_USER_${suffix}_PASSWORD`]!;
    await page.goto("/");
    await page.getByLabel("Email").fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Andar aao" }).click();
    await expect(page.getByLabel("Email")).toHaveCount(0, { timeout: 20000 });
    await expect(page.getByText(/chats|friends/i).first()).toBeVisible({ timeout: 20000 });
    await context.close();
  }
});
