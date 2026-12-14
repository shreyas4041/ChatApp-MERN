// Saved Messages, task assignment and due dates, search filters and poll options.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const mongoose = require("mongoose");

let mongodProc = null;
let mongoDataDir = null;
let serverInstance = null;
let origin = "";
let runSchedulerTick;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const connectDatabase = async () => {
  // A database of its own, because test files run in parallel.
  if (process.env.MONGO_URI) {
    const url = new URL(process.env.MONGO_URI);
    url.pathname = `${url.pathname.replace(/\/$/, "") || "/vynora_test"}_enhancements`;
    await mongoose.connect(url.toString());
    return;
  }
  mongoDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vynora-enhancements-"));
  const port = 27950 + Math.floor(Math.random() * 300);
  mongodProc = spawn("mongod", ["--dbpath", mongoDataDir, "--port", String(port), "--bind_ip", "127.0.0.1"], {
    stdio: "ignore",
  });
  const uri = `mongodb://127.0.0.1:${port}/vynora_enhancements`;
  for (let i = 0; i < 40; i += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 1000 });
      return;
    } catch {
      await pause(250);
    }
  }
  throw new Error("Could not start local mongod for tests.");
};

const api = async (urlPath, { method = "GET", token, body } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${origin}/api${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
};

const ok = async (urlPath, options) => {
  const res = await api(urlPath, options);
  assert.ok(res.status === 200 || res.status === 201, `${urlPath} -> ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
};

test.before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "integration-test-jwt-secret-key-123456";
  process.env.REDIS_URL = "";

  await connectDatabase();
  await mongoose.connection.dropDatabase();

  const { server } = require("../server");
  const { initSocket } = require("../socket");
  const { startWorkers } = require("../workers");
  initSocket(server);
  await startWorkers();
  ({ runSchedulerTick } = require("../services/schedulerService"));
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

  await new Promise((resolve) => {
    serverInstance = server.listen(0, "127.0.0.1", () => {
      origin = `http://127.0.0.1:${serverInstance.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (serverInstance) {
    serverInstance.closeAllConnections?.();
    await new Promise((r) => serverInstance.close(r));
  }
  await mongoose.disconnect().catch(() => {});
  if (mongodProc) {
    mongodProc.kill("SIGTERM");
    await pause(300);
  }
  if (mongoDataDir) fs.rmSync(mongoDataDir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 200).unref();
});

test("enhancements", async (t) => {
  const users = {};
  let group;

  for (const name of ["asha", "bimal", "outsider"]) {
    const data = await ok("/auth/register", {
      method: "POST",
      body: {
        firstName: name,
        lastName: "Tester",
        username: name,
        email: `${name}@example.com`,
        password: "password123",
      },
    });
    users[name] = { id: data._id, token: data.token };
  }
  const { asha, bimal, outsider } = users;
  const request = await ok("/friend-requests", {
    method: "POST",
    token: asha.token,
    body: { receiverId: bimal.id },
  });
  await ok(`/friend-requests/${request._id}/accept`, { method: "PUT", token: bimal.token });
  group = await ok("/conversations/group", {
    method: "POST",
    token: asha.token,
    body: { name: "Planning", members: [bimal.id] },
  });

  const notificationsOf = async (user) => {
    await pause(150);
    const data = await ok("/notifications", { token: user.token });
    return Array.isArray(data) ? data : data.notifications;
  };

  await t.test("Saved Messages is one private chat per person", async () => {
    const first = await ok("/conversations/saved", { method: "POST", token: asha.token });
    const again = await ok("/conversations/saved", { method: "POST", token: asha.token });
    assert.equal(first._id, again._id);
    assert.equal(first.isSaved, true);
    assert.deepEqual(first.members.map((m) => m._id), [asha.id]);

    const theirs = await ok("/conversations/saved", { method: "POST", token: bimal.token });
    assert.notEqual(theirs._id, first._id);

    const peek = await api(`/conversations/${first._id}/messages`, { token: bimal.token });
    assert.equal(peek.status, 403);
  });

  await t.test("tasks take an assignee and a due date, and remind once", async () => {
    const bad = await api(`/conversations/${group._id}/tasks`, {
      method: "POST",
      token: asha.token,
      body: { text: "Not yours", assigneeId: outsider.id },
    });
    assert.equal(bad.status, 400);

    const badDate = await api(`/conversations/${group._id}/tasks`, {
      method: "POST",
      token: asha.token,
      body: { text: "When", dueAt: "soon" },
    });
    assert.equal(badDate.status, 400);

    const updated = await ok(`/conversations/${group._id}/tasks`, {
      method: "POST",
      token: asha.token,
      body: { text: "Write release notes", assigneeId: bimal.id, dueAt: new Date(Date.now() - 1000) },
    });
    const task = updated.tasks[updated.tasks.length - 1];
    assert.equal(task.assignee.username, "bimal");
    assert.ok(task.dueAt);

    await runSchedulerTick();
    await runSchedulerTick();
    const types = (await notificationsOf(bimal)).map((n) => n.type);
    assert.equal(types.filter((x) => x === "taskAssigned").length, 1);
    assert.equal(types.filter((x) => x === "taskDue").length, 1);

    const mine = await ok("/conversations/tasks/mine", { token: bimal.token });
    assert.deepEqual(mine.map((x) => x.text), ["Write release notes"]);
    assert.equal(mine[0].conversation.name, "Planning");
    // It belongs to the assignee now, not to the person who wrote it.
    assert.equal((await ok("/conversations/tasks/mine", { token: asha.token })).length, 0);

    // Moving the date arms the reminder again.
    await ok(`/conversations/${group._id}/tasks/${task._id}`, {
      method: "PUT",
      token: asha.token,
      body: { dueAt: new Date(Date.now() - 500) },
    });
    await runSchedulerTick();
    assert.equal((await notificationsOf(bimal)).filter((n) => n.type === "taskDue").length, 2);

    const cleared = await ok(`/conversations/${group._id}/tasks/${task._id}`, {
      method: "PUT",
      token: asha.token,
      body: { assigneeId: null, dueAt: null },
    });
    assert.equal(cleared.tasks[0].assignee, null);
    assert.equal(cleared.tasks[0].dueAt, null);
  });

  await t.test("search filters by sender, type and date, and pages", async () => {
    const Message = require("../models/Message");
    const base = Date.now() - 100000;
    const make = (sender, i, extra = {}) => ({
      sender: sender.id,
      conversation: group._id,
      content: `report number ${i}`,
      timestamp: new Date(base + i * 1000),
      ...extra,
    });
    await Message.insertMany([
      ...Array.from({ length: 45 }, (_, i) => make(asha, i)),
      make(bimal, 50, { content: "report https://example.com/x" }),
      make(bimal, 51, { type: "image", content: "report photo.png", fileName: "photo.png" }),
    ]);
    const search = (query) =>
      ok(`/conversations/${group._id}/messages/search?${new URLSearchParams(query)}`, { token: asha.token });

    const firstPage = await search({ q: "report" });
    assert.equal(firstPage.length, 40);
    const secondPage = await search({ q: "report", before: firstPage[39].timestamp });
    assert.equal(secondPage.length, 7);
    assert.equal(new Set([...firstPage, ...secondPage].map((m) => m._id)).size, 47);

    assert.equal((await search({ sender: bimal.id })).length, 2);
    assert.equal((await search({ type: "link" })).length, 1);
    assert.equal((await search({ type: "image" })).length, 1);
    const window = await search({
      from: new Date(base + 10000).toISOString(),
      to: new Date(base + 12000).toISOString(),
    });
    assert.equal(window.length, 3);
    // A cursor alone is not a search.
    assert.equal((await search({ before: new Date().toISOString() })).length, 0);
    // The global search takes the same filters.
    const global = await ok(`/messages/search?type=image`, { token: asha.token });
    assert.equal(global.length, 1);
    assert.equal((await ok(`/messages/search?type=image`, { token: outsider.token })).length, 0);
  });

  await t.test("anonymous polls publish counts but never voters", async () => {
    const poll = await ok("/messages/poll", {
      method: "POST",
      token: asha.token,
      body: { conversationId: group._id, question: "Lunch?", options: ["Pizza", "Salad"], anonymous: true },
    });
    const [pizza, salad] = poll.poll.options;
    const vote = (user, option) =>
      ok(`/messages/${poll._id}/poll/vote`, { method: "POST", token: user.token, body: { optionId: option._id } });

    await vote(asha, pizza);
    const result = await vote(bimal, pizza);
    assert.deepEqual(result.myVotes, [pizza._id]);
    assert.deepEqual(result.poll.options.map((o) => o.voteCount), [2, 0]);
    assert.deepEqual(result.poll.options.map((o) => o.votes), [[], []]);

    // Single choice: picking another option moves the vote.
    const moved = await vote(bimal, salad);
    assert.deepEqual(moved.poll.options.map((o) => o.voteCount), [1, 1]);
    assert.deepEqual((await ok(`/messages/${poll._id}/poll/my-vote`, { token: bimal.token })).myVotes, [salad._id]);

    const history = await ok(`/conversations/${group._id}/messages`, { token: asha.token });
    const list = Array.isArray(history) ? history : history.messages;
    const stored = list.find((m) => m._id === poll._id);
    assert.ok(stored.poll.options.every((o) => o.votes.length === 0));
    assert.equal(stored.myVotes, undefined);

    const peek = await api(`/messages/${poll._id}/poll/my-vote`, { token: outsider.token });
    assert.equal(peek.status, 403);
  });

  await t.test("polls close by themselves at their end time", async () => {
    const past = await api("/messages/poll", {
      method: "POST",
      token: asha.token,
      body: { conversationId: group._id, question: "Late?", options: ["a", "b"], closesAt: new Date(Date.now() - 1000) },
    });
    assert.equal(past.status, 400);

    const poll = await ok("/messages/poll", {
      method: "POST",
      token: asha.token,
      body: { conversationId: group._id, question: "Quick?", options: ["a", "b"], closesAt: new Date(Date.now() + 700) },
    });
    const optionId = poll.poll.options[0]._id;
    const voted = await ok(`/messages/${poll._id}/poll/vote`, {
      method: "POST",
      token: bimal.token,
      body: { optionId },
    });
    assert.equal(voted.poll.options[0].voteCount, 1);

    await pause(900);
    const late = await api(`/messages/${poll._id}/poll/vote`, {
      method: "POST",
      token: asha.token,
      body: { optionId },
    });
    assert.equal(late.status, 400);

    await runSchedulerTick();
    const Message = require("../models/Message");
    assert.equal((await Message.findById(poll._id).lean()).poll.closed, true);
  });
});
