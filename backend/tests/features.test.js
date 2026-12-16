// Channels, workspaces, threads, reminders, stories, meetings and account tools.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const mongoose = require("mongoose");

// Live-socket checks use the client library the frontend already installs.
let ioClient = null;
try {
  ioClient = require("../../frontend/node_modules/socket.io-client").io;
} catch {
  /* frontend not installed: socket checks are skipped */
}

let mongodProc = null;
let mongoDataDir = null;
let serverInstance = null;
let origin = "";
let runSchedulerTick;
let Notification;
const sockets = [];

const connectDatabase = async () => {
  // A database of its own, because test files run in parallel.
  if (process.env.MONGO_URI) {
    const url = new URL(process.env.MONGO_URI);
    url.pathname = `${url.pathname.replace(/\/$/, "") || "/vynora_test"}_features`;
    await mongoose.connect(url.toString());
    return url.toString();
  }
  mongoDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vynora-features-"));
  const port = 27600 + Math.floor(Math.random() * 300);
  mongodProc = spawn(
    "mongod",
    ["--dbpath", mongoDataDir, "--port", String(port), "--bind_ip", "127.0.0.1"],
    { stdio: "ignore" },
  );
  const uri = `mongodb://127.0.0.1:${port}/vynora_features`;
  for (let i = 0; i < 40; i += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 1000 });
      return uri;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("Could not start local mongod for tests.");
};

const api = async (urlPath, { method = "GET", token, body, raw = false } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${origin}/api${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = text;
  if (!raw) {
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* keep text */
    }
  }
  return { status: res.status, data };
};

const ok = async (urlPath, options, status) => {
  const res = await api(urlPath, options);
  const expected = status || (res.status === 201 ? 201 : 200);
  assert.equal(res.status, expected, `${urlPath} -> ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
};

const connect = (token) =>
  new Promise((resolve, reject) => {
    const socket = ioClient(origin, { auth: { token }, transports: ["websocket"] });
    sockets.push(socket);
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });

const emit = (socket, event, data) =>
  new Promise((resolve) => socket.emit(event, data, resolve));
const next = (socket, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${event} event`)), 4000);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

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
  Notification = require("../models/Notification");
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

  await new Promise((resolve) => {
    serverInstance = server.listen(0, "127.0.0.1", () => {
      origin = `http://127.0.0.1:${serverInstance.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  sockets.forEach((s) => s.close());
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
  // Queue and scheduler timers would otherwise keep the process alive.
  setTimeout(() => process.exit(), 200).unref();
});

test("new features", async (t) => {
  const users = {};
  let channel;
  let secret;
  let workspace;
  let rootId;

  const register = async (name) => {
    const data = await ok(
      "/auth/register",
      {
        method: "POST",
        body: {
          firstName: name[0].toUpperCase() + name.slice(1),
          lastName: "Tester",
          username: name,
          email: `${name}@example.com`,
          password: "password123",
        },
      },
      201,
    );
    users[name] = { id: data._id, token: data.token };
  };

  const befriend = async (from, to) => {
    const request = await ok(
      "/friend-requests",
      { method: "POST", token: users[from].token, body: { receiverId: users[to].id } },
      201,
    );
    await ok(`/friend-requests/${request._id}/accept`, { method: "PUT", token: users[to].token });
  };

  const send = async (name, conversationId, content, extra = {}) => {
    const { createAndBroadcastMessage } = require("../services/messageService");
    return createAndBroadcastMessage({
      senderId: users[name].id,
      conversationId,
      fields: { content, type: "text", ...extra },
    });
  };

  await t.test("setup", async () => {
    for (const name of ["ann", "ben", "cat", "dan"]) await register(name);
  });

  await t.test("channels: create, browse, join, private ones stay hidden", async () => {
    const { ann, ben } = users;
    channel = await ok(
      "/channels",
      { method: "POST", token: ann.token, body: { name: "#Team Updates!", topic: "news" } },
      201,
    );
    assert.equal(channel.name, "team-updates");
    assert.equal(channel.isChannel, true);
    assert.equal(channel.notifyLevel, "mentions");

    const duplicate = await api("/channels", {
      method: "POST",
      token: ben.token,
      body: { name: "team updates" },
    });
    assert.equal(duplicate.status, 409);

    secret = await ok(
      "/channels",
      { method: "POST", token: ann.token, body: { name: "secret", visibility: "private" } },
      201,
    );

    const browse = await ok("/channels/browse", { token: ben.token });
    assert.deepEqual(browse.map((c) => c.name), ["team-updates"]);
    assert.equal(browse[0].isMember, false);

    assert.equal((await api(`/channels/${secret._id}/join`, { method: "POST", token: ben.token })).status, 404);
    const joined = await ok(`/channels/${channel._id}/join`, { method: "POST", token: ben.token });
    assert.equal(joined.members.length, 2);
    await ok(`/channels/${channel._id}/join`, { method: "POST", token: users.cat.token });

    const forbidden = await api(`/channels/${channel._id}`, {
      method: "PUT",
      token: ben.token,
      body: { topic: "mine now" },
    });
    assert.equal(forbidden.status, 403);
  });

  await t.test("channels notify only on mentions unless asked", async () => {
    const count = (name) => Notification.countDocuments({ recipient: users[name].id });
    const before = { ben: await count("ben"), cat: await count("cat") };

    await send("ann", channel._id, "just an update");
    await pause(150);
    assert.equal(await count("ben"), before.ben);

    await send("ann", channel._id, "hello @ben.");
    await pause(150);
    assert.equal(await count("ben"), before.ben + 1);
    assert.equal(await count("cat"), before.cat);

    await ok(`/conversations/${channel._id}/notify-level`, {
      method: "PUT",
      token: users.cat.token,
      body: { level: "all" },
    });
    await send("ann", channel._id, "another one");
    await pause(150);
    assert.equal(await count("cat"), before.cat + 1);

    await send("ann", channel._id, "@channel heads up");
    await pause(150);
    assert.equal(await count("ben"), before.ben + 2);
  });

  await t.test("threads keep replies out of the main list", async () => {
    const { ann, ben } = users;
    const root = await send("ann", channel._id, "thread start");
    rootId = String(root._id);
    await send("ben", channel._id, "first reply", { threadRoot: rootId });

    const list = await ok(`/conversations/${channel._id}/messages?limit=50`, { token: ann.token });
    assert.ok(!list.some((m) => m.content === "first reply"));
    assert.equal(list.find((m) => m._id === rootId).replyCount, 1);

    const thread = await ok(`/messages/${rootId}/thread`, { token: ben.token });
    assert.equal(thread.replies.length, 1);
    assert.equal((await api(`/messages/${rootId}/thread`, { token: users.dan.token })).status, 403);

    const activity = await ok("/messages/activity", { token: ann.token });
    assert.ok(activity.threads.some((m) => m._id === rootId));
    const benActivity = await ok("/messages/activity", { token: ben.token });
    assert.ok(benActivity.mentions.length >= 1);

    await pause(150);
    assert.ok(await Notification.exists({ recipient: ann.id, type: "threadReply" }));

    await ok(`/messages/${thread.replies[0]._id}`, { method: "DELETE", token: ben.token });
    const after = await ok(`/messages/${rootId}/thread`, { token: ben.token });
    assert.equal(after.root.replyCount, 0);
  });

  await t.test("mark unread, then read again", async () => {
    const { ben } = users;
    await ok(`/conversations/${channel._id}/mark-all-as-read`, { method: "PUT", token: ben.token });
    const unread = await ok(`/conversations/${channel._id}/mark-unread`, {
      method: "PUT",
      token: ben.token,
      body: { messageId: rootId },
    });
    assert.equal(unread.unreadCount, 1);
    await ok(`/conversations/${channel._id}/mark-all-as-read`, { method: "PUT", token: ben.token });
    const mine = await ok("/conversations", { token: ben.token });
    assert.equal(mine.find((c) => c._id === channel._id).unreadCount, 0);
  });

  await t.test("any emoji and custom emoji reactions", async () => {
    const react = (emoji) =>
      api(`/messages/${rootId}/reaction`, { method: "POST", token: users.ben.token, body: { emoji } });
    for (const emoji of ["🚀", "👨‍👩‍👧", "🇮🇳", ":party_parrot:"]) {
      assert.equal((await react(emoji)).status, 200, emoji);
    }
    for (const emoji of ["abc", "123", "<img>", ""]) {
      assert.equal((await react(emoji)).status, 400, emoji);
    }
  });

  await t.test("webhooks post as a bot, and only with the right URL", async () => {
    const hook = await ok(
      `/channels/${channel._id}/webhooks`,
      { method: "POST", token: users.ann.token, body: { name: "CI Bot" } },
      201,
    );
    await ok(hook.path, { method: "POST", body: { text: "Build passed" } });
    assert.equal((await api("/hooks/wrong-token", { method: "POST", body: { text: "x" } })).status, 404);
    const list = await ok(`/conversations/${channel._id}/messages?limit=5`, { token: users.ben.token });
    assert.equal(list.at(-1).botName, "CI Bot");

    await ok(`/channels/${channel._id}/webhooks/${hook._id}`, { method: "DELETE", token: users.ann.token });
    assert.equal((await api(hook.path, { method: "POST", body: { text: "x" } })).status, 404);
  });

  await t.test("archived channels reject messages", async () => {
    await ok(`/channels/${secret._id}/archive`, {
      method: "PUT",
      token: users.ann.token,
      body: { archived: true },
    });
    await assert.rejects(send("ann", secret._id, "anyone?"), /archived/);
    const active = await ok("/conversations", { token: users.ann.token });
    assert.ok(!active.some((c) => c._id === secret._id));
  });

  await t.test("workspaces: roles, guests, user groups, emoji", async () => {
    const { ann, ben, cat, dan } = users;
    workspace = await ok("/workspaces", { method: "POST", token: ann.token, body: { name: "Acme" } }, 201);
    assert.equal(workspace.myRole, "owner");
    const base = `/workspaces/${workspace._id}`;

    await ok(`${base}/members`, { method: "POST", token: ann.token, body: { userId: ben.id } }, 201);
    await ok(
      `${base}/members`,
      { method: "POST", token: ann.token, body: { userId: cat.id, role: "guest" } },
      201,
    );
    assert.equal((await api(base, { token: dan.token })).status, 404);

    const benChannels = await ok(`/channels/browse?workspace=${workspace._id}`, { token: ben.token });
    assert.deepEqual(benChannels.map((c) => [c.name, c.isMember]), [["general", true]]);
    const guestChannels = await ok(`/channels/browse?workspace=${workspace._id}`, { token: cat.token });
    assert.equal(guestChannels.length, 0);
    const guestCreate = await api("/channels", {
      method: "POST",
      token: cat.token,
      body: { name: "nope", workspaceId: workspace._id },
    });
    assert.equal(guestCreate.status, 403);

    // The same name is free in another workspace.
    const dev = await ok(
      "/channels",
      { method: "POST", token: ben.token, body: { name: "team-updates", workspaceId: workspace._id } },
      201,
    );

    await ok(`${base}/groups/developers`, {
      method: "PUT",
      token: ann.token,
      body: { name: "Developers", memberIds: [ben.id] },
    });
    await ok(`/conversations/group/${dev._id}/add`, {
      method: "PUT",
      token: ben.token,
      body: { userId: ann.id },
    });
    const message = await send("ann", dev._id, "ship it @developers");
    assert.deepEqual(message.mentions.map((m) => String(m._id)), [ben.id]);

    await ok(`${base}/emojis`, { method: "POST", token: ben.token, body: { name: "acme", url: "/uploads/photos/a.png" } }, 201);
    const badEmoji = await api(`${base}/emojis`, {
      method: "POST",
      token: ben.token,
      body: { name: "bad", url: "/uploads/../server.js" },
    });
    assert.equal(badEmoji.status, 400);

    const invite = await ok(`${base}/invite`, { method: "POST", token: ann.token });
    await ok("/workspaces/join", { method: "POST", token: dan.token, body: { code: invite.inviteCode } });

    const cannot = await api(`${base}/members/${dan.id}`, { method: "DELETE", token: ben.token });
    assert.equal(cannot.status, 403);
    await ok(`${base}/members/${dan.id}`, { method: "DELETE", token: ann.token });
    const danChats = await ok("/conversations", { token: dan.token });
    assert.ok(!danChats.some((c) => c.workspace === workspace._id));
  });

  await t.test("reminders arrive when due", async () => {
    const { ben } = users;
    const bad = await api("/messages/reminders", {
      method: "POST",
      token: ben.token,
      body: { messageId: rootId, remindAt: new Date(Date.now() - 1000) },
    });
    assert.equal(bad.status, 400);
    await ok(
      "/messages/reminders",
      { method: "POST", token: ben.token, body: { messageId: rootId, remindAt: new Date(Date.now() + 300) } },
      201,
    );
    await ok(
      "/messages/reminders",
      {
        method: "POST",
        token: ben.token,
        body: { conversationId: channel._id, note: "stand up", remindAt: new Date(Date.now() + 3600000) },
      },
      201,
    );
    assert.equal((await ok("/messages/reminders", { token: ben.token })).length, 2);
    await pause(400);
    await runSchedulerTick();
    await pause(150);
    assert.ok(await Notification.exists({ recipient: ben.id, type: "reminder" }));
    assert.equal((await ok("/messages/reminders", { token: ben.token })).length, 1);
  });

  await t.test("one notification can be dismissed, only by its owner", async () => {
    const { ann, ben } = users;
    const alert = await Notification.create({ recipient: ben.id, type: "reminder", content: "Reminder: test" });
    const url = `/notifications/${alert._id}`;
    assert.equal((await api(url, { method: "DELETE", token: ann.token })).status, 404);
    assert.equal((await api("/notifications/nope", { method: "DELETE", token: ben.token })).status, 400);
    await ok(url, { method: "DELETE", token: ben.token });
    assert.equal(await Notification.countDocuments({ _id: alert._id }), 0);
  });

  await t.test("stories are for friends and show who viewed", async () => {
    const { ann, ben, dan } = users;
    await befriend("ann", "ben");
    const story = await ok(
      "/stories",
      { method: "POST", token: ann.token, body: { type: "text", content: "Hello day" } },
      201,
    );
    assert.equal((await ok("/stories", { token: dan.token })).length, 0);
    const seen = await ok("/stories", { token: ben.token });
    assert.equal(seen[0].hasUnseen, true);
    assert.equal(seen[0].stories[0].viewers, undefined);
    // The author is told about a new view, but not about the same person again.
    let updates = 0;
    const watcher = ioClient ? await connect(ann.token) : null;
    watcher?.on("storiesUpdated", () => {
      updates += 1;
    });
    await ok(`/stories/${story._id}/view`, { method: "POST", token: ben.token });
    await ok(`/stories/${story._id}/view`, { method: "POST", token: ben.token });
    await pause(250);
    if (watcher) assert.equal(updates, 1);
    assert.equal((await api(`/stories/${story._id}/view`, { method: "POST", token: dan.token })).status, 404);
    const mine = await ok("/stories", { token: ann.token });
    assert.equal(mine[0].stories[0].viewers.length, 1);

    await mongoose.model("Story").updateOne({ _id: story._id }, { expiresAt: new Date(0) });
    await runSchedulerTick();
    assert.equal(await mongoose.model("Story").countDocuments(), 0);
  });

  await t.test("suggestions, preferences, status and do-not-disturb", async () => {
    const { ann, ben, cat } = users;
    await befriend("ben", "cat");
    const suggested = await ok("/users/suggestions", { token: ann.token });
    assert.equal(suggested[0].username, "cat");
    assert.equal(suggested[0].mutualCount, 1);

    const prefs = await ok("/users/preferences", {
      method: "PUT",
      token: ann.token,
      body: { chatFolders: [{ name: "Clients" }], chatWallpaper: "dots" },
    });
    assert.equal(prefs.chatFolders[0].id, "clients");
    const filed = await ok(`/conversations/${channel._id}/category`, {
      method: "PUT",
      token: ann.token,
      body: { category: "clients" },
    });
    assert.equal(filed.category, "clients");

    await ok("/users/status", { method: "PUT", token: ben.token, body: { text: "Lunch", emoji: "🍜" } });
    await ok("/users/privacy", {
      method: "PUT",
      token: ben.token,
      body: { dnd: { enabled: true, start: "00:00", end: "23:59", tzOffset: -330 } },
    });
    const { isInDnd } = require("../utils/dnd");
    const user = (dnd) => ({ privacy: { dnd: { enabled: true, tzOffset: -330, ...dnd } } });
    // 18:00 UTC is 23:30 in India.
    const now = new Date("2026-01-01T18:00:00Z");
    assert.equal(isInDnd(user({ start: "22:00", end: "07:00" }), now), true);
    assert.equal(isInDnd(user({ start: "09:00", end: "17:00" }), now), false);
    assert.equal(isInDnd({ privacy: {} }, now), false);
  });

  await t.test("group details and chat export", async () => {
    await ok(`/conversations/group/${channel._id}/details`, {
      method: "PUT",
      token: users.ann.token,
      body: { description: "All the news", rules: "Be kind" },
    });
    const txt = await api(`/conversations/${channel._id}/export?format=txt`, {
      token: users.ben.token,
      raw: true,
    });
    assert.match(txt.data, /CI Bot: Build passed/);
    const json = await ok(`/conversations/${channel._id}/export?format=json`, { token: users.ben.token });
    assert.ok(json.messages.length > 3);
  });

  await t.test("call quality reports are stored", async () => {
    await ok(
      "/calls/quality",
      { method: "POST", token: users.ann.token, body: { avgRttMs: 420, packetLossPct: 9 } },
      201,
    );
  });

  await t.test("live: send ack, whiteboard, attendance, repeating meeting, huddle", { skip: !ioClient }, async () => {
    const { ann, ben, dan } = users;
    const a = await connect(ann.token);
    const b = await connect(ben.token);
    const d = await connect(dan.token);

    const sent = await emit(a, "sendMessage", { conversationId: channel._id, content: "with ack", type: "text" });
    assert.equal(sent.ok, true);
    const refused = await emit(d, "sendMessage", { conversationId: channel._id, content: "hi", type: "text" });
    assert.equal(refused.ok, false);

    const startsAt = new Date(Date.now() + 60 * 1000);
    const meeting = await ok(
      "/meetings",
      {
        method: "POST",
        token: ann.token,
        body: { title: "Daily", scheduledFor: startsAt, recurrence: "daily", inviteeIds: [ben.id] },
      },
      201,
    );
    const code = meeting.code;
    assert.equal(meeting.recurrence, "daily");
    assert.equal((await emit(a, "meeting:join", { code })).ok, true);
    assert.equal((await emit(b, "meeting:join", { code })).ok, true);

    const stroke = { points: [[0.1, 0.1], [0.5, 0.5]], color: "#ff0000", width: 4 };
    const received = next(b, "meeting:board-stroke");
    a.emit("meeting:board-stroke", stroke);
    assert.deepEqual((await received).points, stroke.points);
    a.emit("meeting:board-stroke", { points: [[9, 9]], color: "red", width: 999 });
    const rejoin = await emit(b, "meeting:join", { code });
    assert.equal(rejoin.whiteboard.length, 1);

    await pause(1100);
    b.emit("meeting:leave");
    await pause(300);
    const attendance = await ok(`/meetings/${code}/attendance`, { token: ann.token });
    const benRow = attendance.people.find((p) => p.user === ben.id);
    assert.ok(benRow.totalSeconds >= 1);
    assert.equal(benRow.inMeeting, false);
    assert.equal(benRow.sessions.length, 1);
    assert.equal((await api(`/meetings/${code}/attendance`, { token: dan.token })).status, 403);

    const ended = await ok(`/meetings/${code}/end`, { method: "POST", token: ann.token });
    assert.equal(new Date(ended.nextAt).getTime(), startsAt.getTime() + 24 * 3600 * 1000);
    assert.equal((await ok(`/meetings/${code}`, { token: ann.token })).status, "scheduled");

    const announced = next(b, "huddleUpdated");
    const huddle = await ok(`/meetings/group/${channel._id}`, { method: "POST", token: ann.token, body: {} }, 201);
    assert.equal(huddle.isHuddle, true);
    assert.equal(huddle.callType, "audio");
    assert.equal((await announced).participantCount, 0);
    assert.equal((await emit(d, "meeting:join", { code: huddle.code })).ok, false);
    const joined = next(b, "huddleUpdated");
    assert.equal((await emit(a, "meeting:join", { code: huddle.code })).ok, true);
    assert.equal((await joined).participantCount, 1);
  });

  await t.test("live: more than six people can be in one meeting", { skip: !ioClient }, async () => {
    const meeting = await ok("/meetings", { method: "POST", token: users.ann.token, body: { title: "All hands" } }, 201);
    const guests = ["ann", "ben", "cat", "dan"];
    for (const name of ["eve", "fay", "gus", "hal"]) {
      await register(name);
      guests.push(name);
    }

    const joined = [];
    for (const name of guests) {
      const socket = await connect(users[name].token);
      const reply = await emit(socket, "meeting:join", { code: meeting.code });
      assert.equal(reply.ok, true, `${name}: ${reply.error}`);
      assert.equal(reply.participants.length, joined.length);
      joined.push(socket);
    }
    joined.forEach((socket) => socket.emit("meeting:leave"));
    await pause(300);
  });

  await t.test("live: meeting chat is saved, and only for people in the meeting", { skip: !ioClient }, async () => {
    const { ann, ben, cat } = users;
    const meeting = await ok(
      "/meetings",
      { method: "POST", token: ann.token, body: { title: "Planning", inviteeIds: [ben.id] } },
      201,
    );
    const url = `/meetings/${meeting.code}/chat`;
    const host = await connect(ann.token);
    const invitee = await connect(ben.token);
    const outsider = await connect(cat.token);
    assert.equal((await emit(host, "meeting:join", { code: meeting.code })).ok, true);

    // An invitee hears about it without being in the room.
    const heard = next(invitee, "meetingChatMessage");
    host.emit("meeting:chat", { text: "agenda is in the doc" });
    assert.equal((await heard).text, "agenda is in the doc");

    // A stranger can neither read nor write.
    assert.equal((await api(url, { token: cat.token })).status, 403);
    assert.equal((await api(url, { method: "POST", token: cat.token, body: { text: "hi" } })).status, 403);
    assert.ok(!(await ok("/meetings/chats", { token: cat.token })).some((c) => c.code === meeting.code));

    // A reply from outside the room reaches the people inside it.
    const inRoom = next(host, "meeting:chat");
    await ok(url, { method: "POST", token: ben.token, body: { text: "thanks" } }, 201);
    assert.equal((await inRoom).text, "thanks");
    assert.equal((await api(url, { method: "POST", token: ben.token, body: { text: "  " } })).status, 400);

    // Joining shows what was said; being removed takes it away again.
    const joined = await emit(outsider, "meeting:join", { code: meeting.code });
    assert.deepEqual(joined.chatLog.map((m) => m.text), ["agenda is in the doc", "thanks"]);
    assert.equal((await api(url, { token: cat.token })).status, 200);
    const kicked = next(outsider, "meeting:kicked");
    host.emit("meeting:kick", { userId: cat.id });
    await kicked;
    assert.equal((await api(url, { token: cat.token })).status, 403);

    // Still there after the meeting is over.
    await ok(`/meetings/${meeting.code}/end`, { method: "POST", token: ann.token });
    const saved = await ok(url, { token: ann.token });
    assert.equal(saved.status, "ended");
    assert.equal(saved.messages.length, 2);
    assert.equal(saved.messages[0].user.email, undefined);
    const row = (await ok("/meetings/chats", { token: ben.token })).find((c) => c.code === meeting.code);
    assert.equal(row.lastMessage.text, "thanks");
  });

  await t.test("export my data and delete my account", async () => {
    const { ann, ben } = users;
    const data = await ok("/users/me/export", { token: ann.token });
    assert.equal(data.profile.username, "ann");
    assert.equal(data.profile.password, undefined);

    const wrong = await api("/users/me", { method: "DELETE", token: ann.token, body: { password: "nope" } });
    assert.equal(wrong.status, 403);
    await ok("/users/me", { method: "DELETE", token: ann.token, body: { password: "password123" } });
    assert.equal((await api("/auth/me", { token: ann.token })).status, 401);

    // Ownership moved on, so nothing is left without an admin.
    const after = await ok(`/workspaces/${workspace._id}`, { token: ben.token });
    assert.equal(after.myRole, "owner");
    const chats = await ok("/conversations", { token: ben.token });
    const kept = chats.find((c) => c._id === channel._id);
    assert.ok(kept.adminIds.length >= 1);
    assert.ok(!kept.adminIds.includes(ann.id));
    const people = await ok("/users", { token: ben.token });
    assert.ok(!(people.users || people).some((u) => u.firstName === "Deleted"));
  });

  await t.test("message read info and live meeting polls + end summary", async () => {
    const { ben, cat } = users;
    const dm = await ok("/conversations", { method: "POST", token: ben.token, body: { userId: cat.id } });
    const msg = await send("ben", dm._id, "Read check");
    const infoBefore = await ok(`/messages/${msg._id}/info`, { token: ben.token });
    assert.equal(infoBefore.readBy.length, 0);
    assert.equal(infoBefore.unreadBy.length, 1);

    const meeting = await ok("/meetings", { method: "POST", token: ben.token, body: { title: "Poll Sync" } });
    const host = await connect(ben.token);
    const guest = await connect(cat.token);
    await emit(host, "meeting:join", { code: meeting.code });
    await emit(guest, "meeting:join", { code: meeting.code });

    const pollsPromise = next(guest, "meeting:polls");
    host.emit("meeting:poll-create", { question: "Ship today?", options: ["Yes", "Tomorrow"] });
    const { polls } = await pollsPromise;
    assert.equal(polls.length, 1);

    const votedPromise = next(host, "meeting:polls");
    guest.emit("meeting:poll-vote", { pollId: polls[0].id, optionIndex: 0 });
    const afterVote = await votedPromise;
    assert.equal(afterVote.polls[0].options[0].votes.length, 1);

    const ended = await ok(`/meetings/${meeting.code}/end`, { method: "POST", token: ben.token });
    assert.equal(ended.summary.title, "Poll Sync");
    assert.ok(ended.summary.durationMin >= 1);
    assert.ok(ended.summary.attendeeCount >= 1);
  });
});
