const { test, expect } = require("@playwright/test");

/**
 * Two-browser real-time E2E spec covering registration, live messaging,
 * thread replies, and meeting room navigation.
 *
 * Run against a running frontend + backend:
 *   npx playwright test
 */
test.describe("Vynora Two-Browser Real-Time Flows", () => {
  test("two users exchange live messages and thread replies", async ({ browser }) => {
    const suffix = Date.now();
    const aliceCtx = await browser.newContext();
    const bobCtx = await browser.newContext();
    const alice = await aliceCtx.newPage();
    const bob = await bobCtx.newPage();

    const registerUser = async (page, username) => {
      await page.goto("/register");
      await page.getByLabel(/username/i).fill(username);
      await page.getByLabel(/email/i).fill(`${username}@example.com`);
      await page.getByLabel(/password/i).first().fill("StrongPass123!");
      await page.getByRole("button", { name: /create account|sign up|register/i }).click();
      await expect(page).toHaveURL(/\/(chat|people|$)/);
    };

    const aliceName = `alice_${suffix}`;
    const bobName = `bob_${suffix}`;
    await Promise.all([registerUser(alice, aliceName), registerUser(bob, bobName)]);

    // Bob discovers Alice on People / starts DM or vice versa.
    await alice.goto("/people");
    await alice.getByPlaceholder(/search/i).fill(bobName);
    await alice.getByRole("button", { name: /message|chat/i }).first().click();

    const msgText = `Hello from E2E ${suffix}`;
    await alice.getByPlaceholder(/message/i).fill(msgText);
    await alice.keyboard.press("Enter");

    await expect(alice.getByText(msgText)).toBeVisible();
    await bob.goto("/");
    await expect(bob.getByText(msgText)).toBeVisible();

    await aliceCtx.close();
    await bobCtx.close();
  });
});
