const zlib = require("zlib");
const { test, expect } = require("@playwright/test");
const { apiCall, createFriends, openAs, openChat, sendMessage, bubble } = require("./helpers");

const makeGroup = async (request) => {
  const people = await createFriends(request);
  const group = await apiCall(request, "/conversations/group", {
    token: people.alice.token,
    data: { name: `Plan${Date.now().toString(36)}`, members: [people.bob.id] },
  });
  return { ...people, group };
};

// A large noisy PNG, so there is something worth compressing.
const largePng = (size) => {
  const crc = (buf) => {
    let c = ~0;
    for (const byte of buf) {
      c ^= byte;
      for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size * 3; x += 1) raw[y * (size * 3 + 1) + 1 + x] = (x * 7 + y * 13 + ((x * y) % 251)) & 255;
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 0 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

test("Saved Messages keeps notes to yourself", async ({ browser, request }) => {
  const { alice } = await createFriends(request);
  const page = await openAs(browser, alice);
  await page.getByRole("button", { name: "Saved Messages" }).first().click();
  await sendMessage(page, "Remember the milk");
  await expect(bubble(page, "Remember the milk")).toBeVisible();
  await expect(page.getByRole("button", { name: "Voice call", exact: true })).toHaveCount(0);
  await page.reload();
  await openChat(page, "Saved Messages");
  await expect(bubble(page, "Remember the milk")).toBeVisible();
  await page.context().close();
});

test("a task can be assigned with a due date and shows under My tasks", async ({ browser, request }) => {
  const { alice, bob, group } = await makeGroup(request);
  const page = await openAs(browser, alice);
  await openChat(page, group.name);
  // The info column is docked on wide screens; open it where it is not.
  const tab = page.getByRole("button", { name: "Notes & Tasks" });
  if (!(await tab.isVisible())) await page.getByRole("button", { name: "Open conversation info" }).click();
  await tab.click();
  await page.getByRole("textbox", { name: "New checklist item" }).fill("Ship the release");
  await page.getByLabel("Assign to").selectOption({ label: bob.username });
  await page.getByLabel("Due", { exact: true }).fill("2030-01-15T10:00");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText(`@${bob.username} · Due`)).toBeVisible();

  const bobPage = await openAs(browser, bob);
  await bobPage.goto("/activity");
  await bobPage.getByRole("tab", { name: "My tasks" }).or(bobPage.getByRole("button", { name: "My tasks" })).click();
  await expect(bobPage.getByText("Ship the release")).toBeVisible();
  await bobPage.getByRole("checkbox", { name: "Mark Ship the release complete" }).click();
  await expect(bobPage.getByText("No open tasks")).toBeVisible();

  await page.context().close();
  await bobPage.context().close();
});

test("an anonymous poll counts votes and remembers your own", async ({ browser, request }) => {
  const { alice, bob, group } = await makeGroup(request);
  const alicePage = await openAs(browser, alice);
  const bobPage = await openAs(browser, bob);
  await openChat(alicePage, group.name);
  await openChat(bobPage, group.name);

  await alicePage.getByRole("button", { name: "More actions" }).click();
  await alicePage.getByRole("menuitem", { name: "Create poll" }).click();
  await alicePage.getByLabel("Question").fill("Lunch?");
  await alicePage.getByPlaceholder("Option 1").fill("Pizza");
  await alicePage.getByPlaceholder("Option 2").fill("Salad");
  await alicePage.getByLabel("Anonymous voting").check();
  await alicePage.getByLabel("Close automatically").selectOption({ label: "After 1 day" });
  await alicePage.getByRole("button", { name: "Send poll" }).click();

  await bobPage.getByRole("button", { name: /Pizza/ }).click();
  await expect(bobPage.getByRole("button", { name: /Pizza/ })).toHaveAttribute("aria-pressed", "true");
  await expect(alicePage.getByText(/1 vote · Anonymous · Closes/)).toBeVisible();
  await expect(alicePage.getByRole("button", { name: /Pizza/ })).toHaveAttribute("aria-pressed", "false");

  await bobPage.reload();
  await openChat(bobPage, group.name);
  await expect(bobPage.getByRole("button", { name: /Pizza/ })).toHaveAttribute("aria-pressed", "true");

  await alicePage.context().close();
  await bobPage.context().close();
});

test("search can be narrowed by type", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const page = await openAs(browser, alice);
  await openChat(page, bob.username);
  await sendMessage(page, "plain budget note");
  await sendMessage(page, "budget sheet https://example.com/budget");
  await expect(bubble(page, "plain budget note")).toBeVisible();

  await page.getByRole("button", { name: "Search in chat" }).click();
  await page.getByRole("textbox", { name: "Search messages" }).fill("budget");
  const results = page.getByRole("button").filter({ hasText: `@${alice.username}:` });
  await expect(results).toHaveCount(2);
  // The panel's filter button comes after the sidebar's.
  await page.getByRole("button", { name: "Search filters" }).last().click();
  await page.getByRole("combobox", { name: "Type" }).selectOption("link");
  await expect(results).toHaveCount(1);
  await page.context().close();
});

test("large photos are shrunk before upload", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const page = await openAs(browser, alice);
  await openChat(page, bob.username);
  const original = largePng(2400);
  await page.locator('input[type="file"]').first().setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: original,
  });
  await expect(page.getByLabel("Send photos in original quality")).toBeVisible();
  const upload = page.waitForResponse((r) => r.url().includes("/files/upload"));
  await page.getByRole("button", { name: "Send message" }).click();
  const sent = await (await upload).json();
  expect(sent.mimeType).toBe("image/webp");
  const stored = await request.get(`${process.env.E2E_API_URL}${sent.fileUrl}`);
  expect((await stored.body()).length).toBeLessThan(original.length / 2);
  await page.context().close();
});

test("a long chat only renders its newest messages until you scroll up", async ({ browser, request }) => {
  test.setTimeout(180_000); // sending 90 messages takes a while
  const { alice, bob, chat } = await createFriends(request);
  const page = await openAs(browser, alice);
  await openChat(page, bob.username);
  for (let i = 1; i <= 90; i += 1) await sendMessage(page, `line ${i}`);
  await expect(page.getByText("line 90", { exact: true }).last()).toBeVisible({ timeout: 40_000 });
  const shown = page.locator("[data-message-id]");
  await expect.poll(() => shown.count()).toBeLessThanOrEqual(60);
  // Scrolling to the top brings the older ones in.
  await shown.first().evaluate((el) => {
    const box = el.closest(".overflow-y-auto");
    box.scrollTop = 10;
    box.scrollTop = 0;
    box.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect.poll(() => shown.count()).toBeGreaterThan(60);
  await page.context().close();
  expect(chat._id).toBeTruthy();
});

test("the chat screen follows the chosen language", async ({ browser, request }) => {
  const { alice, bob } = await createFriends(request);
  const page = await openAs(browser, alice);
  await page.evaluate(() => window.localStorage.setItem("orbit_lang", "hi"));
  await page.reload();
  await page.getByRole("button").filter({ hasText: bob.username }).first().click();
  await expect(page.getByRole("textbox", { name: "संदेश", exact: true })).toBeVisible();
  await page.goto("/calls");
  await expect(page.getByRole("heading", { name: "कॉल", exact: true })).toBeVisible();
  await page.goto("/meetings");
  await expect(page.getByText("नई मीटिंग")).toBeVisible();
  await page.context().close();
});
