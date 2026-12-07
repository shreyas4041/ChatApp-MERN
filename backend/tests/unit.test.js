const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-for-unit-tests";

const { applyPrivacy, canViewerSeePresence } = require("../utils/privacy");
const { isGroupAdmin, getUserSettings } = require("../utils/conversationService");
const { isPrivateIp } = require("../services/linkPreviewService");
const { getVapidKeys, encryptWebPushPayload } = require("../services/pushService");

test("applyPrivacy masks online and lastSeen according to viewer relationship", () => {
  const target = {
    _id: "u1",
    username: "alice",
    online: true,
    lastSeen: new Date("2026-01-01T00:00:00Z"),
    friends: ["u2"],
    privacy: { showOnlineStatus: "friends", showLastSeen: "nobody" },
  };

  const forFriend = applyPrivacy(target, "u2");
  assert.equal(forFriend.online, true);
  assert.equal(forFriend.lastSeen, null);
  assert.equal(forFriend.friends, undefined);

  const forStranger = applyPrivacy(target, "u3");
  assert.equal(forStranger.online, false);
  assert.equal(forStranger.onlineHidden, true);
  assert.equal(forStranger.lastSeen, null);

  const forSelf = applyPrivacy(target, "u1");
  assert.equal(forSelf.online, true);
  assert.ok(forSelf.lastSeen);
  assert.equal(canViewerSeePresence(target, "u2", "showOnlineStatus"), true);
  assert.equal(canViewerSeePresence(target, "u3", "showOnlineStatus"), false);
});

test("isGroupAdmin supports both primary admin and admins array", () => {
  const conv = {
    isGroupChat: true,
    admin: "u1",
    admins: ["u1", "u2"],
  };
  assert.equal(isGroupAdmin(conv, "u1"), true);
  assert.equal(isGroupAdmin(conv, "u2"), true);
  assert.equal(isGroupAdmin(conv, "u3"), false);
  assert.equal(isGroupAdmin({ isGroupChat: false, admin: "u1" }, "u1"), false);
});

test("getUserSettings expires past mutedUntil automatically", () => {
  const conv = {
    userSettings: [
      {
        user: "u1",
        isMuted: true,
        mutedUntil: new Date(Date.now() - 10000),
      },
      {
        user: "u2",
        isMuted: true,
        mutedUntil: new Date(Date.now() + 60000),
      },
    ],
  };
  assert.equal(getUserSettings(conv, "u1").isMuted, false);
  assert.equal(getUserSettings(conv, "u2").isMuted, true);
});

test("linkPreviewService blocks private/loopback IPs against SSRF", () => {
  assert.equal(isPrivateIp("127.0.0.1"), true);
  assert.equal(isPrivateIp("10.0.0.5"), true);
  assert.equal(isPrivateIp("192.168.1.1"), true);
  assert.equal(isPrivateIp("172.16.5.4"), true);
  assert.equal(isPrivateIp("169.254.169.254"), true);
  assert.equal(isPrivateIp("93.184.216.34"), false);
});

test("pushService generates valid VAPID keys and RFC 8291 aes128gcm ciphertext", () => {
  const keys = getVapidKeys();
  assert.ok(keys.publicKey.length > 20);
  assert.ok(keys.privateKey.length > 20);

  const clientEcdh = crypto.createECDH("prime256v1");
  clientEcdh.generateKeys();
  const toB64u = (b) =>
    Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const sub = {
    endpoint: "https://push.example.com/sub/123",
    keys: {
      p256dh: toB64u(clientEcdh.getPublicKey()),
      auth: toB64u(crypto.randomBytes(16)),
    },
  };
  const encrypted = encryptWebPushPayload(sub, Buffer.from(JSON.stringify({ title: "Hi" })));
  assert.ok(Buffer.isBuffer(encrypted));
  assert.ok(encrypted.length > 86); // 16 salt + 4 rs + 1 idlen + 65 key + ciphertext
});
