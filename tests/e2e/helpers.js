const { expect } = require("@playwright/test");

const PASSWORD = "StrongPass123!";
let counter = 0;
const uniqueName = (base) => `${base}${Date.now().toString(36)}${(counter += 1)}`;

const apiCall = async (request, path, { token, method = "post", data } = {}) => {
  const response = await request[method](`${process.env.E2E_API_URL}/api${path}`, {
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  expect(response.ok(), `${path} -> ${response.status()} ${await response.text()}`).toBeTruthy();
  return response.json();
};

const createUser = async (request, base) => {
  const username = uniqueName(base);
  const data = await apiCall(request, "/auth/register", {
    data: { firstName: base, lastName: "Tester", username, email: `${username}@example.com`, password: PASSWORD },
  });
  return { id: data._id, token: data.token, username };
};

// Two friends with a one-to-one chat already open between them.
const createFriends = async (request) => {
  const alice = await createUser(request, "alice");
  const bob = await createUser(request, "bob");
  const invite = await apiCall(request, "/friend-requests", { token: alice.token, data: { receiverId: bob.id } });
  await apiCall(request, `/friend-requests/${invite._id}/accept`, { token: bob.token, method: "put" });
  const chat = await apiCall(request, "/conversations", { token: alice.token, data: { userId: bob.id } });
  return { alice, bob, chat };
};

// A browser of their own for this user, already logged in.
const openAs = async (browser, user) => {
  const context = await browser.newContext();
  await context.addInitScript((token) => window.localStorage.setItem("token", token), user.token);
  const page = await context.newPage();
  await page.goto("/chat");
  return page;
};

const openChat = async (page, name) => {
  await page.getByRole("button").filter({ hasText: name }).first().click();
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeVisible();
};

const sendMessage = async (page, text) => {
  const box = page.getByRole("textbox", { name: "Message", exact: true });
  await box.fill(text);
  await box.press("Enter");
};

// The text inside a message bubble (the chat list shows a preview of it too).
const bubble = (page, text) => page.locator("[data-message-id]").getByText(text);

module.exports = { PASSWORD, uniqueName, apiCall, createUser, createFriends, openAs, openChat, sendMessage, bubble };
