const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const mongoose = require("mongoose");

let mongodProc = null;
let mongoDataDir = null;
let baseUrl = "";

const startMongoIfNeeded = async () => {
  if (process.env.MONGO_URI) return process.env.MONGO_URI;

  mongoDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-test-mongo-"));
  const port = 27019 + Math.floor(Math.random() * 500);

  mongodProc = spawn(
    "mongod",
    ["--dbpath", mongoDataDir, "--port", String(port), "--bind_ip", "127.0.0.1"],
    { stdio: "ignore" },
  );

  const uri = `mongodb://127.0.0.1:${port}/orbit_test`;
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

let serverInstance = null;
let User;
let Message;
let runSchedulerTick;

const apiFetch = async (urlPath, { method = "GET", token, body } = {}) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
};

test.before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "integration-test-jwt-secret-key-123456";
  process.env.REDIS_URL = "";

  const uri = await startMongoIfNeeded();
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }
  await mongoose.connection.dropDatabase();

  const { server } = require("../server");
  const { initSocket } = require("../socket");
  const { startWorkers } = require("../workers");
  initSocket(server);
  await startWorkers();

  User = require("../models/User");
  Message = require("../models/Message");
  ({ runSchedulerTick } = require("../services/schedulerService"));

  await new Promise((resolve) => {
    serverInstance = server.listen(0, "127.0.0.1", () => {
      const addr = serverInstance.address();
      baseUrl = `http://127.0.0.1:${addr.port}/api`;
      resolve();
    });
  });
});

test.after(async () => {
  if (serverInstance) await new Promise((r) => serverInstance.close(r));
  await mongoose.disconnect().catch(() => {});
  if (mongodProc) {
    mongodProc.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 300));
  }
  if (mongoDataDir) {
    fs.rmSync(mongoDataDir, { recursive: true, force: true });
  }
});

test("Full-stack API integration suite", async (t) => {
  let aliceToken;
  let aliceId;
  let bobToken;
  let bobId;
  let carolToken;
  let carolId;
  let groupId;

  await t.test("Register users and test forgot/reset password flow", async () => {
    const r1 = await apiFetch("/auth/register", {
      method: "POST",
      body: {
        firstName: "Alice",
        lastName: "One",
        username: "alice_test",
        email: "alice@example.com",
        password: "password123",
      },
    });
    assert.equal(r1.status, 201);
    aliceToken = r1.data.token;
    aliceId = r1.data._id;

    const r2 = await apiFetch("/auth/register", {
      method: "POST",
      body: {
        firstName: "Bob",
        lastName: "Two",
        username: "bob_test",
        email: "bob@example.com",
        password: "password123",
      },
    });
    assert.equal(r2.status, 201);
    bobToken = r2.data.token;
    bobId = r2.data._id;

    const r3 = await apiFetch("/auth/register", {
      method: "POST",
      body: {
        firstName: "Carol",
        lastName: "Three",
        username: "carol_test",
        email: "carol@example.com",
        password: "password123",
      },
    });
    assert.equal(r3.status, 201);
    carolToken = r3.data.token;
    carolId = r3.data._id;

    const forgot = await apiFetch("/auth/forgot-password", {
      method: "POST",
      body: { email: "bob@example.com" },
    });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.data.devResetCode);

    const reset = await apiFetch("/auth/reset-password", {
      method: "POST",
      body: {
        email: "bob@example.com",
        code: forgot.data.devResetCode,
        newPassword: "newpassword123",
      },
    });
    assert.equal(reset.status, 200);

    // Old token should be revoked after reset.
    const oldMe = await apiFetch("/auth/me", { token: bobToken });
    assert.equal(oldMe.status, 401);

    const loginNew = await apiFetch("/auth/login", {
      method: "POST",
      body: { identifier: "bob@example.com", password: "newpassword123" },
    });
    assert.equal(loginNew.status, 200);
    bobToken = loginNew.data.token;
  });

  await t.test("Privacy settings update and enforcement", async () => {
    await User.updateOne({ _id: bobId }, { online: true, lastSeen: new Date() });
    const priv = await apiFetch("/users/privacy", {
      method: "PUT",
      token: bobToken,
      body: { showOnlineStatus: "nobody", showLastSeen: "nobody", sendReadReceipts: false },
    });
    assert.equal(priv.status, 200);
    assert.equal(priv.data.privacy.showOnlineStatus, "nobody");

    const list = await apiFetch("/users?search=bob_test", { token: aliceToken });
    assert.equal(list.status, 200);
    const bobEntry = list.data.find((u) => u._id === bobId);
    assert.equal(bobEntry.online, false);
    assert.equal(bobEntry.lastSeen, null);
  });

  await t.test("Group chat multi-admin, onlyAdminsCanPost, invite link, mute, draft, disappearing, pin", async () => {
    const grp = await apiFetch("/conversations/group", {
      method: "POST",
      token: aliceToken,
      body: { name: "Core Team", members: [bobId] },
    });
    assert.equal(grp.status, 201);
    groupId = grp.data._id;

    // Promote Bob to admin
    const adm = await apiFetch(`/conversations/group/${groupId}/admins`, {
      method: "PUT",
      token: aliceToken,
      body: { userId: bobId, isAdmin: true },
    });
    assert.equal(adm.status, 200);
    assert.ok(adm.data.adminIds.includes(bobId));

    // Toggle onlyAdminsCanPost
    const settings = await apiFetch(`/conversations/group/${groupId}/settings`, {
      method: "PUT",
      token: bobToken,
      body: { onlyAdminsCanPost: true },
    });
    assert.equal(settings.status, 200);
    assert.equal(settings.data.onlyAdminsCanPost, true);

    // Generate invite link & have Carol join
    const inv = await apiFetch(`/conversations/group/${groupId}/invite-link`, {
      method: "POST",
      token: aliceToken,
    });
    assert.equal(inv.status, 200);
    assert.ok(inv.data.inviteCode);

    const preview = await apiFetch(`/conversations/invite/${inv.data.inviteCode}`, {
      token: carolToken,
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.name, "Core Team");

    const joined = await apiFetch(`/conversations/invite/${inv.data.inviteCode}/join`, {
      method: "POST",
      token: carolToken,
    });
    assert.equal(joined.status, 200);
    assert.ok(joined.data.members.some((m) => m._id === carolId));

    // Non-admin Carol cannot schedule a message while onlyAdminsCanPost is true
    const blockedSched = await apiFetch("/messages/scheduled", {
      method: "POST",
      token: carolToken,
      body: {
        conversationId: groupId,
        content: "Blocked message",
        scheduledFor: new Date(Date.now() + 60000).toISOString(),
      },
    });
    assert.equal(blockedSched.status, 403);

    // Mute + Draft
    const muted = await apiFetch(`/conversations/${groupId}/mute`, {
      method: "PUT",
      token: carolToken,
      body: { muted: true, durationMinutes: 60 },
    });
    assert.equal(muted.status, 200);
    assert.equal(muted.data.isMuted, true);

    const draftRes = await apiFetch(`/conversations/${groupId}/draft`, {
      method: "PUT",
      token: aliceToken,
      body: { draft: "Unfinished note" },
    });
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.data.draft, "Unfinished note");
  });

  await t.test("Polls, search, star, pin, scheduled dispatch, disappearing messages, GIFs", async () => {
    const pollRes = await apiFetch("/messages/poll", {
      method: "POST",
      token: aliceToken,
      body: {
        conversationId: groupId,
        question: "Lunch spot?",
        options: ["Pizza", "Tacos"],
      },
    });
    assert.equal(pollRes.status, 201);
    const pollMsgId = pollRes.data._id;
    const optId = pollRes.data.poll.options[0]._id;

    const voteRes = await apiFetch(`/messages/${pollMsgId}/poll/vote`, {
      method: "POST",
      token: bobToken,
      body: { optionId: optId },
    });
    assert.equal(voteRes.status, 200);
    assert.equal(voteRes.data.poll.options[0].votes.length, 1);

    const starRes = await apiFetch(`/messages/${pollMsgId}/star`, {
      method: "POST",
      token: aliceToken,
    });
    assert.equal(starRes.status, 200);
    assert.ok(starRes.data.starredBy.includes(aliceId));

    const pinRes = await apiFetch(`/conversations/${groupId}/messages/${pollMsgId}/pin`, {
      method: "PUT",
      token: aliceToken,
    });
    assert.equal(pinRes.status, 200);
    assert.equal(pinRes.data.pinnedMessages.length, 1);

    const searchConv = await apiFetch(`/conversations/${groupId}/messages/search?q=Lunch`, {
      token: aliceToken,
    });
    assert.equal(searchConv.status, 200);
    assert.equal(searchConv.data.length, 1);

    const searchGlobal = await apiFetch("/messages/search?q=Lunch", { token: bobToken });
    assert.equal(searchGlobal.status, 200);
    assert.equal(searchGlobal.data.length, 1);

    // Scheduled message
    const sched = await apiFetch("/messages/scheduled", {
      method: "POST",
      token: aliceToken,
      body: {
        conversationId: groupId,
        content: "Scheduled hello!",
        scheduledFor: new Date(Date.now() + 10000).toISOString(),
      },
    });
    assert.equal(sched.status, 201);

    // Fast-forward scheduledFor in DB and run scheduler tick
    const ScheduledMessage = require("../models/ScheduledMessage");
    await ScheduledMessage.updateOne(
      { _id: sched.data._id },
      { $set: { scheduledFor: new Date(Date.now() - 1000) } },
    );
    await runSchedulerTick();

    const msgs = await apiFetch(`/conversations/${groupId}/messages`, { token: aliceToken });
    assert.ok(msgs.data.some((m) => m.content === "Scheduled hello!"));

    // Disappearing timer + expiry
    const disRes = await apiFetch(`/conversations/${groupId}/disappearing`, {
      method: "PUT",
      token: aliceToken,
      body: { duration: 30 },
    });
    assert.equal(disRes.status, 200);
    assert.equal(disRes.data.disappearingDuration, 30);

    const expMsg = await Message.create({
      sender: aliceId,
      conversation: groupId,
      content: "Vanish soon",
      expiresAt: new Date(Date.now() - 1000),
    });
    await runSchedulerTick();
    assert.equal(await Message.exists({ _id: expMsg._id }), null);

    // GIFs & Stickers
    const gifs = await apiFetch("/messages/gifs?q=wave", { token: aliceToken });
    assert.equal(gifs.status, 200);
    assert.ok(gifs.data.gifs.length > 0);
    assert.ok(gifs.data.stickers.length > 0);
  });

  await t.test("Group call creation", async () => {
    const gc = await apiFetch(`/meetings/group/${groupId}`, {
      method: "POST",
      token: aliceToken,
      body: { callType: "video" },
    });
    assert.equal(gc.status, 201);
    assert.ok(gc.data.code);
  });

  await t.test("Reports, client error logging, and Admin site operations", async () => {
    // Non-admin blocked
    const denied = await apiFetch("/admin/overview", { token: aliceToken });
    assert.equal(denied.status, 403);

    // Client error log
    const clientErr = await apiFetch("/events/client", {
      method: "POST",
      body: { message: "Test client crash", type: "ui_test" },
    });
    assert.equal(clientErr.status, 202);

    // Report Carol
    const rep = await apiFetch("/reports", {
      method: "POST",
      token: bobToken,
      body: { reportedUserId: carolId, reason: "spam", details: "Sending spam" },
    });
    assert.equal(rep.status, 201);

    // Promote Alice to admin
    await User.updateOne({ _id: aliceId }, { role: "admin" });

    const overview = await apiFetch("/admin/overview", { token: aliceToken });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.users.total >= 3);
    assert.ok(overview.data.reports.open >= 1);

    const reports = await apiFetch("/admin/reports?status=open", { token: aliceToken });
    assert.equal(reports.status, 200);
    assert.ok(reports.data.length >= 1);

    const handled = await apiFetch(`/admin/reports/${reports.data[0]._id}`, {
      method: "PUT",
      token: aliceToken,
      body: { status: "resolved", resolutionNote: "Suspended user", action: "suspend", suspendHours: 24 },
    });
    assert.equal(handled.status, 200);
    assert.equal(handled.data.status, "resolved");

    // Carol's existing session should be revoked (401) and new login blocked (403)
    const carolMe = await apiFetch("/auth/me", { token: carolToken });
    assert.equal(carolMe.status, 401);

    const carolLogin = await apiFetch("/auth/login", {
      method: "POST",
      body: { identifier: "carol@example.com", password: "password123" },
    });
    assert.equal(carolLogin.status, 403);

    const restored = await apiFetch(`/admin/users/${carolId}/restore`, {
      method: "PUT",
      token: aliceToken,
    });
    assert.equal(restored.status, 200);
    assert.equal(restored.data.user.accountStatus, "active");

    const audit = await apiFetch("/admin/audit", { token: aliceToken });
    assert.equal(audit.status, 200);
    assert.ok(audit.data.length >= 2);
  });

  await t.test("Scoped Delete for me vs everyone (messages, clear chat, delete conversation)", async () => {
    const { createAndBroadcastMessage } = require("../services/messageService");
    const convRes = await apiFetch("/conversations", {
      method: "POST",
      token: aliceToken,
      body: { userId: bobId },
    });
    assert.ok([200, 201].includes(convRes.status));
    const dmId = convRes.data._id;

    const m1 = await createAndBroadcastMessage({
      conversationId: dmId,
      senderId: bobId,
      fields: { content: "First secret", type: "text" },
    });
    const m2 = await createAndBroadcastMessage({
      conversationId: dmId,
      senderId: bobId,
      fields: { content: "Second message", type: "text" },
    });
    assert.ok(m2._id);

    // Alice deletes Bob's first message ONLY for herself (and receives nextLastMessage for sync)
    const delMe = await apiFetch(`/messages/${m1._id}?scope=me`, {
      method: "DELETE",
      token: aliceToken,
    });
    assert.equal(delMe.status, 200);
    assert.equal(delMe.data.scope, "me");
    assert.equal(delMe.data.nextLastMessage._id, String(m2._id));

    // Read-receipt timestamps on individual message read (reset Alice's privacy back to default first)
    await apiFetch("/users/privacy", {
      method: "PUT",
      token: aliceToken,
      body: { sendReadReceipts: true },
    });
    const readRes = await apiFetch(`/conversations/messages/${m2._id}/mark-as-read`, {
      method: "PUT",
      token: aliceToken,
    });
    assert.equal(readRes.status, 200);
    assert.ok(readRes.data.readReceipts.some((r) => String(r.user) === aliceId && r.readAt));

    const aliceMsgs1 = await apiFetch(`/conversations/${dmId}/messages`, { token: aliceToken });
    const bobMsgs1 = await apiFetch(`/conversations/${dmId}/messages`, { token: bobToken });
    assert.ok(!aliceMsgs1.data.some((m) => m._id === String(m1._id)));
    assert.ok(bobMsgs1.data.some((m) => m._id === String(m1._id)));

    // Alice deletes the entire conversation for herself
    const delConvMe = await apiFetch(`/conversations/${dmId}?scope=me`, {
      method: "DELETE",
      token: aliceToken,
    });
    assert.equal(delConvMe.status, 200);

    const aliceConvs = await apiFetch("/conversations", { token: aliceToken });
    const bobConvs = await apiFetch("/conversations", { token: bobToken });
    assert.ok(!aliceConvs.data.some((c) => c._id === dmId));
    assert.ok(bobConvs.data.some((c) => c._id === dmId));

    // Bob sends a new message -> conversation automatically reappears for Alice without old history
    const m3 = await createAndBroadcastMessage({
      conversationId: dmId,
      senderId: bobId,
      fields: { content: "Fresh start", type: "text" },
    });

    const aliceConvsAfter = await apiFetch("/conversations", { token: aliceToken });
    assert.ok(aliceConvsAfter.data.some((c) => c._id === dmId));
    const aliceMsgsAfter = await apiFetch(`/conversations/${dmId}/messages`, { token: aliceToken });
    assert.equal(aliceMsgsAfter.data.length, 1);
    assert.equal(aliceMsgsAfter.data[0]._id, String(m3._id));
  });

  await t.test("Call escalation to multi-party meeting & Recordings Vault CRUD", async () => {
    const esc = await apiFetch("/meetings/escalate", {
      method: "POST",
      token: aliceToken,
      body: { peerId: bobId, inviteeIds: [carolId], callType: "video", title: "Escalated sync" },
    });
    assert.equal(esc.status, 201);
    assert.ok(esc.data.code);

    const fd = new FormData();
    fd.append("recording", new Blob(["dummy-webm-bytes"], { type: "video/webm" }), "call.webm");
    fd.append("title", "Call with Bob");
    fd.append("sourceType", "call");
    fd.append("duration", "12");
    fd.append("participants", JSON.stringify([bobId]));

    const upRes = await fetch(`${baseUrl}/recordings`, {
      method: "POST",
      headers: { Authorization: `Bearer ${aliceToken}` },
      body: fd,
    });
    assert.equal(upRes.status, 201);
    const createdRec = await upRes.json();
    assert.equal(createdRec.title, "Call with Bob");
    assert.ok(createdRec.fileUrl.startsWith("/uploads/recordings/"));

    // Only Alice can see/delete her recording
    const bobRecs = await apiFetch("/recordings", { token: bobToken });
    assert.equal(bobRecs.status, 200);
    assert.equal(bobRecs.data.length, 0);

    const aliceRecs = await apiFetch("/recordings", { token: aliceToken });
    assert.equal(aliceRecs.status, 200);
    assert.equal(aliceRecs.data.length, 1);

    const emailRes = await apiFetch(`/recordings/${createdRec._id}/email`, {
      method: "POST",
      token: aliceToken,
    });
    assert.equal(emailRes.status, 200);

    const bobDel = await apiFetch(`/recordings/${createdRec._id}`, {
      method: "DELETE",
      token: bobToken,
    });
    assert.equal(bobDel.status, 404);

    const aliceDel = await apiFetch(`/recordings/${createdRec._id}`, {
      method: "DELETE",
      token: aliceToken,
    });
    assert.equal(aliceDel.status, 200);
  });

  await t.test("Notification levels, channel notes/tasks, translation & transcripts", async () => {
    const grp = await apiFetch("/conversations/group", {
      method: "POST",
      token: aliceToken,
      body: { name: "Release Team", members: [bobId] },
    });
    assert.equal(grp.status, 201);
    const gid = grp.data._id;

    const notif = await apiFetch(`/conversations/${gid}/notification-level`, {
      method: "PUT",
      token: bobToken,
      body: { notificationLevel: "mentions", keywordAlerts: ["deploy", "urgent"] },
    });
    assert.equal(notif.status, 200);
    assert.equal(notif.data.notificationLevel, "mentions");
    assert.deepEqual(notif.data.keywordAlerts, ["deploy", "urgent"]);

    const notes = await apiFetch(`/conversations/${gid}/notes`, {
      method: "PUT",
      token: aliceToken,
      body: { notes: "Release checklist v2" },
    });
    assert.equal(notes.status, 200);
    assert.equal(notes.data.notes, "Release checklist v2");

    const addTask = await apiFetch(`/conversations/${gid}/tasks`, {
      method: "POST",
      token: bobToken,
      body: { text: "Tag v2.0.0" },
    });
    assert.equal(addTask.status, 201);
    assert.equal(addTask.data.tasks.length, 1);
    const taskId = addTask.data.tasks[0]._id;

    const toggleTask = await apiFetch(`/conversations/${gid}/tasks/${taskId}`, {
      method: "PUT",
      token: aliceToken,
      body: { done: true },
    });
    assert.equal(toggleTask.status, 200);
    assert.equal(toggleTask.data.tasks[0].done, true);

    const delTask = await apiFetch(`/conversations/${gid}/tasks/${taskId}`, {
      method: "DELETE",
      token: aliceToken,
    });
    assert.equal(delTask.status, 200);
    assert.equal(delTask.data.tasks.length, 0);

    const msg = await Message.create({
      sender: aliceId,
      conversation: gid,
      content: "hello",
      type: "text",
    });

    const tr = await apiFetch(`/messages/${msg._id}/translate`, {
      method: "POST",
      token: bobToken,
      body: { targetLang: "hi" },
    });
    assert.equal(tr.status, 200);
    assert.equal(tr.data.targetLang, "hi");
    assert.ok(tr.data.translatedText.length > 0);

    const saveTr = await apiFetch(`/messages/${msg._id}/transcript`, {
      method: "PUT",
      token: aliceToken,
      body: { transcript: "Voice check one two" },
    });
    assert.equal(saveTr.status, 200);
    assert.equal(saveTr.data.transcript, "Voice check one two");
  });

  await t.test("Meeting .ics calendar invite & SFU session endpoint", async () => {
    const scheduledFor = new Date(Date.now() + 3600 * 1000).toISOString();
    const created = await apiFetch("/meetings", {
      method: "POST",
      token: aliceToken,
      body: {
        title: "Weekly Standup",
        scheduledFor,
        recurrence: "weekly",
        inviteeIds: [bobId],
      },
    });
    assert.equal(created.status, 201);
    const code = created.data.code;

    const ics = await apiFetch(`/meetings/${code}/ics`, { token: bobToken });
    assert.equal(ics.status, 200);
    assert.ok(typeof ics.data === "string");
    assert.ok(ics.data.includes("BEGIN:VCALENDAR"));
    assert.ok(ics.data.includes("RRULE:FREQ=WEEKLY"));

    const sfu = await apiFetch(`/meetings/${code}/sfu-token`, { token: aliceToken });
    assert.equal(sfu.status, 200);
    assert.equal(sfu.data.mode, "mesh");
    assert.equal(sfu.data.maxParticipants, null);
  });

  await t.test("Single-channel guest access isolates channel from workspace", async () => {
    const ws = await apiFetch("/workspaces", {
      method: "POST",
      token: aliceToken,
      body: { name: "Acme Studio" },
    });
    assert.equal(ws.status, 201);

    const ch = await apiFetch("/channels", {
      method: "POST",
      token: aliceToken,
      body: { name: "partner-sync", workspaceId: ws.data._id, visibility: "private" },
    });
    assert.equal(ch.status, 201);

    const inv = await apiFetch(`/conversations/group/${ch.data._id}/invite-link`, {
      method: "POST",
      token: aliceToken,
    });
    assert.equal(inv.status, 200);
    assert.ok(inv.data.inviteCode);

    const preview = await apiFetch(`/conversations/invite/${inv.data.inviteCode}`, {
      token: bobToken,
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.isChannel, true);
    assert.equal(preview.data.isGuestInvite, true);

    const joined = await apiFetch(`/conversations/invite/${inv.data.inviteCode}/join`, {
      method: "POST",
      token: bobToken,
    });
    assert.equal(joined.status, 200);
    assert.equal(joined.data.isGuest, true);
    assert.ok(joined.data.guestMemberIds.includes(bobId));

    const bobWs = await apiFetch("/workspaces", { token: bobToken });
    assert.equal(bobWs.status, 200);
    assert.ok(!bobWs.data.some((w) => w._id === ws.data._id));
  });
});
