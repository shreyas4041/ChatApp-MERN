const { test, expect } = require("@playwright/test");
const { PASSWORD, uniqueName, createFriends, openAs, openChat, sendMessage, bubble } = require("./helpers");

test("a new person can sign up and lands in the app", async ({ page }) => {
  const username = uniqueName("newbie");
  await page.goto("/auth");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("First name").fill("New");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email", { exact: true }).fill(`${username}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/chat/);
});

test("two people exchange messages live", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const alicePage = await openAs(browser, alice);
  const bobPage = await openAs(browser, bob);
  await openChat(alicePage, bob.username);
  await openChat(bobPage, alice.username);

  await sendMessage(alicePage, "Hello Bob, are you there?");
  await expect(bubble(bobPage, "Hello Bob, are you there?")).toBeVisible();

  await sendMessage(bobPage, "Yes, right here.");
  await expect(bubble(alicePage, "Yes, right here.")).toBeVisible();

  await alicePage.context().close();
  await bobPage.context().close();
});

test("one person calls, the other answers, and either can hang up", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const alicePage = await openAs(browser, alice);
  const bobPage = await openAs(browser, bob);
  await openChat(alicePage, bob.username);

  await alicePage.getByRole("button", { name: "Voice call", exact: true }).click();
  await bobPage.getByRole("button", { name: "Accept call" }).click();

  // Both sides show the running call.
  await expect(alicePage.getByRole("button", { name: "End call" })).toBeVisible();
  await expect(alicePage.getByText(/^\d\d:\d\d$/).first()).toBeVisible({ timeout: 30_000 });
  await expect(bobPage.getByText(/^\d\d:\d\d$/).first()).toBeVisible({ timeout: 30_000 });

  await bobPage.getByRole("button", { name: "End call" }).click();
  await expect(alicePage.getByRole("button", { name: "End call" })).toBeHidden();

  await alicePage.context().close();
  await bobPage.context().close();
});
