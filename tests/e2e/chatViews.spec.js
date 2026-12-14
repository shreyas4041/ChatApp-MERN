const { test, expect } = require("@playwright/test");
const { apiCall, createFriends, openAs, openChat, sendMessage, bubble } = require("./helpers");

const chip = (page, name) => page.getByRole("button", { name, exact: true });
const messageBox = (page) => page.getByRole("textbox", { name: "Message", exact: true });

test("the Unread filter shows only chats with something new", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const alicePage = await openAs(browser, alice);
  await chip(alicePage, "Unread").click();
  await expect(alicePage.getByText("You're all caught up")).toBeVisible();

  const bobPage = await openAs(browser, bob);
  await openChat(bobPage, alice.username);
  await sendMessage(bobPage, "are you there?");

  const row = alicePage.getByRole("button").filter({ hasText: bob.username });
  await expect(row).toBeVisible();
  await row.first().click();
  await expect(bubble(alicePage, "are you there?")).toBeVisible();
  await expect(row.first()).toBeVisible(); // stays while you read it
  await alicePage.context().close();
  await bobPage.context().close();
});

test("a chat has Chat, Shared and Notes tabs", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const page = await openAs(browser, alice);
  await openChat(page, bob.username);
  await messageBox(page).fill("not sent yet");

  await page.getByRole("tab", { name: "Notes", exact: true }).click();
  await expect(messageBox(page)).toBeHidden();
  const panel = page.getByRole("tabpanel");
  await panel.getByRole("textbox", { name: "Shared notes" }).fill("Door code is on the fridge");
  await panel.getByRole("button", { name: "Save notes" }).click();
  await expect(panel.getByRole("button", { name: "Save notes" })).toHaveCount(0);

  await page.getByRole("tab", { name: "Shared", exact: true }).click();
  await expect(panel.getByRole("heading", { name: "Files & Media" })).toBeVisible();

  await page.getByRole("tab", { name: "Chat", exact: true }).click();
  await expect(messageBox(page)).toHaveValue("not sent yet");
  await page.context().close();
});

test("Drafts lists unsent messages and can delete them", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const page = await openAs(browser, alice);
  await openChat(page, bob.username);
  await messageBox(page).fill("half written reply");

  await page.getByRole("button", { name: /^Drafts/ }).click();
  const dialog = page.getByRole("dialog", { name: "Drafts" });
  await expect(dialog.getByText("half written reply")).toBeVisible();
  await dialog.getByRole("button", { name: `Delete draft for ${bob.username}` }).click();
  await expect(dialog.getByText("No drafts.")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(messageBox(page)).toHaveValue("");

  // It stays deleted after a reload.
  await page.waitForTimeout(1500);
  await page.reload();
  await openChat(page, bob.username);
  await expect(messageBox(page)).toHaveValue("");
  await page.context().close();
});

test("meeting chat is still there after the meeting", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const meeting = await apiCall(request, "/meetings", {
    token: alice.token,
    data: { title: "Weekly review", inviteeIds: [bob.id] },
  });

  const alicePage = await openAs(browser, alice);
  await alicePage.goto(`/meet/${meeting.code}`);
  await alicePage.getByRole("button", { name: "Join now" }).click();
  await alicePage.getByRole("button", { name: "Chat", exact: true }).click();
  await alicePage.getByPlaceholder("Send a message to everyone...").fill("notes are in the drive");
  await alicePage.getByRole("button", { name: "Send", exact: true }).click();
  await expect(alicePage.getByText("notes are in the drive")).toBeVisible();
  await apiCall(request, `/meetings/${meeting.code}/end`, { token: alice.token });

  const bobPage = await openAs(browser, bob);
  await chip(bobPage, "Meeting chats").click();
  const row = bobPage.getByRole("button").filter({ hasText: "Weekly review" });
  await expect(row).toContainText("notes are in the drive");
  await row.click();
  const dialog = bobPage.getByRole("dialog", { name: "Weekly review" });
  await expect(dialog.getByText("notes are in the drive")).toBeVisible();
  await dialog.getByPlaceholder("Send a message to everyone...").fill("got them, thanks");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  await expect(dialog.getByText("got them, thanks")).toBeVisible();

  // The reply reaches Alice's list too.
  await alicePage.goto("/chat");
  await chip(alicePage, "Meeting chats").click();
  await expect(alicePage.getByRole("button").filter({ hasText: "Weekly review" })).toContainText("got them, thanks");
  await alicePage.context().close();
  await bobPage.context().close();
});
