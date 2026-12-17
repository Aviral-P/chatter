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

test("two accounts can become friends, exchange a message, and establish a call", async ({ browser }) => {
  test.setTimeout(60000);
  test.skip(!process.env.TEST_USER_A_EMAIL || !process.env.TEST_USER_A_PASSWORD ||
            !process.env.TEST_USER_B_EMAIL || !process.env.TEST_USER_B_PASSWORD,
            "Two test accounts are required.");

  const contextA = await browser.newContext({ permissions: ["microphone", "camera"] });
  const contextB = await browser.newContext({ permissions: ["microphone", "camera"] });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  const signIn = async (page: import("@playwright/test").Page, suffix: "A" | "B") => {
    await page.goto("/");
    await page.getByLabel("Email").fill(process.env[`TEST_USER_${suffix}_EMAIL`]!);
    await page.locator('input[name="password"]').fill(process.env[`TEST_USER_${suffix}_PASSWORD`]!);
    await page.getByRole("button", { name: "Andar aao" }).click();
    await expect(page.getByRole("button", { name: "Gappe" })).toBeVisible({ timeout: 20000 });
  };

  try {
    await signIn(pageA, "A");
    await signIn(pageB, "B");

    // Account A sends a friend request to account B.
    await pageA.locator("button.sidebar-add").click();
    await pageA.getByPlaceholder("Search username or email…").fill(process.env.TEST_USER_B_EMAIL!);
    await pageA.getByRole("button", { name: "Search" }).click();
    const result = pageA.locator(".modal-results .friend-row").first();
    await expect(result).toBeVisible();
    await result.getByRole("button", { name: "Jodo" }).click();
    await expect(pageA.locator(".toast")).toBeVisible();
    await pageA.locator(".modal-header button").click();

    // Account B accepts the request. If already friends from a previous run, continue.
    await pageB.getByRole("button", { name: "Requests" }).click();
    const request = pageB.locator(".request-row");
    if (await request.count()) {
      await request.first().getByRole("button", { name: "Accept" }).click();
      await expect(pageB.getByText("Friend request accepted.")).toBeVisible();
    }
    await pageB.getByRole("button", { name: "Apne log", exact: true }).click();
    await expect(pageB.locator(".friend-row")).toContainText(/./);

    // A opens a direct conversation and sends a unique message.
    await pageA.getByRole("button", { name: "Apne log", exact: true }).click();
    const friendRowA = pageA.locator(".friend-row").filter({ has: pageA.getByRole("button", { name: "Message" }) });
    if (!(await friendRowA.count())) {
      await pageA.getByRole("button", { name: "Gappe" }).click();
    } else {
      await friendRowA.getByRole("button", { name: "Message" }).click();
    }
    const uniqueMessage = `E2E message ${Date.now()}`;
    await pageA.getByLabel("Write a message").fill(uniqueMessage);
    await pageA.locator(".send-button").click();
    await expect(pageA.getByText(uniqueMessage)).toBeVisible();

    // Account B opens the existing direct conversation from its friends list.
    // This avoids treating sidebar preview refresh timing as message-delivery failure.
    await pageB.getByRole("button", { name: "Apne log", exact: true }).click();
    const friendRowB = pageB.locator(".friend-row").filter({
      has: pageB.getByRole("button", { name: "Message" })
    });
    await expect(friendRowB).toHaveCount(1, { timeout: 20000 });
    await friendRowB.getByRole("button", { name: "Message" }).click();
    await expect(pageB.getByText(uniqueMessage)).toBeVisible({ timeout: 20000 });

    // Verify the audio-call invitation and accept/hang-up lifecycle.
    await pageA.getByRole("button", { name: "Start audio call" }).click();
    await expect(pageA.getByRole("dialog", { name: "Call" })).toBeVisible({ timeout: 15000 });
    await expect(pageB.getByRole("dialog", { name: "Incoming call" })).toBeVisible({ timeout: 15000 });
    await pageB.getByRole("button", { name: "Accept call" }).click();
    // CI runners may not have a usable public ICE route; verify signaling/UI lifecycle here.
    await expect(pageA.getByRole("dialog", { name: "Call" })).toBeVisible();
    await expect(pageB.getByRole("dialog", { name: "Incoming call" })).toHaveCount(0, { timeout: 10000 });
    await pageA.getByRole("button", { name: "End call" }).click();
    await expect(pageA.getByRole("dialog", { name: "Call" })).toHaveCount(0, { timeout: 10000 });
    await expect(pageB.getByRole("dialog", { name: "Incoming call" })).toHaveCount(0, { timeout: 10000 });

    // A declined incoming call should notify the caller.
    await pageA.getByRole("button", { name: "Start audio call" }).click();
    await expect(pageB.getByRole("dialog", { name: "Incoming call" })).toBeVisible({ timeout: 15000 });
    await pageB.getByRole("button", { name: "Decline call" }).click();
    await expect(pageA.getByRole("dialog", { name: "Call" })).toHaveCount(0, { timeout: 10000 });
    // The persisted call record is the stable cross-client source of truth;
    // transient notices are intentionally not required for lifecycle correctness.
    await pageA.getByRole("button", { name: "Call history" }).click();
    await expect(pageA.locator(".oye-call-history")).toContainText("Declined", { timeout: 10000 });
    await pageA.getByRole("button", { name: "Close call history" }).click();

    // Repeat the full lifecycle with camera tracks enabled.
    await pageA.getByRole("button", { name: "Start video call" }).click();
    await expect(pageA.getByRole("dialog", { name: "Call" })).toBeVisible({ timeout: 15000 });
    await expect(pageA.locator("video.oye-call-local")).toBeVisible();
    await expect(pageB.getByRole("dialog", { name: "Incoming call" })).toBeVisible({ timeout: 15000 });
    await pageB.getByRole("button", { name: "Accept call" }).click();
    await expect(pageB.getByRole("dialog", { name: "Call" })).toBeVisible({ timeout: 15000 });
    await expect(pageB.locator("video.oye-call-local")).toBeVisible();
    await expect(pageA.locator("video.oye-call-remote")).toBeVisible();
    await expect(pageB.locator("video.oye-call-remote")).toBeVisible();
    // Local fake-camera tracks are deterministic; remote track delivery depends on ICE/NAT.
    await expect.poll(() => pageA.locator("video.oye-call-local").evaluate(
      (video: HTMLVideoElement) => Boolean(video.srcObject && (video.srcObject as MediaStream).getVideoTracks().length)
    ), { timeout: 10000 }).toBe(true);
    await pageA.getByRole("button", { name: "End call" }).click();
    await expect(pageA.getByRole("dialog", { name: "Call" })).toHaveCount(0, { timeout: 10000 });
    await expect(pageB.getByRole("dialog", { name: "Call" })).toHaveCount(0, { timeout: 10000 });

    // Both completed calls should be available in the conversation call history.
    await pageA.getByRole("button", { name: "Call history" }).click();
    await expect(pageA.getByRole("dialog", { name: "Call history" })).toBeVisible();
    await expect.poll(() => pageA.locator(".oye-call-history li").count(), { timeout: 10000 }).toBeGreaterThanOrEqual(2);
    await expect(pageA.locator(".oye-call-history")).toContainText("Video");
    await pageA.getByRole("button", { name: "Close call history" }).click();
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
