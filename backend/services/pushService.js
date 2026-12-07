const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const PushSubscription = require("../models/PushSubscription");

const VAPID_CACHE_PATH = path.join(__dirname, "../.vapid.json");
let cachedKeys = null;

const toBase64Url = (buf) =>
  Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64Url = (str) => {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64");
};

const getVapidKeys = () => {
  if (cachedKeys) return cachedKeys;

  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cachedKeys = {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
      subject: process.env.VAPID_SUBJECT || "mailto:admin@vynora.app",
    };
    return cachedKeys;
  }

  try {
    if (fs.existsSync(VAPID_CACHE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_CACHE_PATH, "utf8"));
      if (parsed.publicKey && parsed.privateKey) {
        cachedKeys = {
          publicKey: parsed.publicKey,
          privateKey: parsed.privateKey,
          subject: process.env.VAPID_SUBJECT || "mailto:admin@vynora.app",
        };
        return cachedKeys;
      }
    }
  } catch (_err) {
    // Regenerate below if cache is unreadable.
  }

  // Generate an EC P-256 keypair in raw uncompressed (65-byte) + raw scalar (32-byte) format.
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const keys = {
    publicKey: toBase64Url(ecdh.getPublicKey()),
    privateKey: toBase64Url(ecdh.getPrivateKey()),
    subject: process.env.VAPID_SUBJECT || "mailto:admin@vynora.app",
  };
  try {
    fs.writeFileSync(VAPID_CACHE_PATH, JSON.stringify({ publicKey: keys.publicKey, privateKey: keys.privateKey }, null, 2));
  } catch (_err) {
    // Read-only filesystem fallback: keep in memory.
  }
  cachedKeys = keys;
  return cachedKeys;
};

const signVapidJwt = (audience, keys) => {
  const header = toBase64Url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const payload = toBase64Url(
    JSON.stringify({
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: keys.subject,
    }),
  );
  const unsigned = `${header}.${payload}`;

  // Convert raw 32-byte private + 65-byte public into JWK for Node crypto.
  const pub = fromBase64Url(keys.publicKey);
  const x = toBase64Url(pub.subarray(1, 33));
  const y = toBase64Url(pub.subarray(33, 65));
  const keyObj = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x, y, d: keys.privateKey },
    format: "jwk",
  });

  const sig = crypto.sign("sha256", Buffer.from(unsigned), {
    key: keyObj,
    dsaEncoding: "ieee-p1363",
  });
  return `${unsigned}.${toBase64Url(sig)}`;
};

// RFC 8291 (aes128gcm) Web Push payload encryption.
const encryptWebPushPayload = (subscription, payloadBuffer) => {
  const clientPublic = fromBase64Url(subscription.keys.p256dh);
  const authSecret = fromBase64Url(subscription.keys.auth);

  const localEcdh = crypto.createECDH("prime256v1");
  localEcdh.generateKeys();
  const localPublic = localEcdh.getPublicKey();
  const sharedSecret = localEcdh.computeSecret(clientPublic);

  const salt = crypto.randomBytes(16);

  // Key derivation per RFC 8291 Section 3.3
  const prkKey = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      sharedSecret,
      authSecret,
      Buffer.concat([Buffer.from("WebPush: info\0"), clientPublic, localPublic]),
      32,
    ),
  );
  const cek = Buffer.from(
    crypto.hkdfSync("sha256", prkKey, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16),
  );
  const nonce = Buffer.from(
    crypto.hkdfSync("sha256", prkKey, salt, Buffer.from("Content-Encoding: nonce\0"), 12),
  );

  // Record with delimiter 0x02 (final record)
  const paddedPlaintext = Buffer.concat([payloadBuffer, Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(paddedPlaintext), cipher.final(), cipher.getAuthTag()]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, rs, Buffer.from([localPublic.length]), localPublic]);
  return Buffer.concat([header, encrypted]);
};

const sendPushNotification = async (subscription, payload) => {
  const keys = getVapidKeys();
  const url = new URL(subscription.endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const jwt = signVapidJwt(audience, keys);
  const body = encryptWebPushPayload(subscription, Buffer.from(JSON.stringify(payload), "utf8"));

  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
    },
    body,
  });

  if (response.status === 404 || response.status === 410) {
    await PushSubscription.deleteOne({ _id: subscription._id }).catch(() => {});
  }
  return response.status;
};

const sendPushToUser = async (userId, payload) => {
  const subs = await PushSubscription.find({ user: userId });
  if (!subs.length) return 0;
  let sent = 0;
  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        const status = await sendPushNotification(sub, payload);
        if (status >= 200 && status < 300) sent += 1;
      } catch (_err) {
        // Push delivery best-effort; never crash caller.
      }
    }),
  );
  return sent;
};

module.exports = {
  getVapidKeys,
  encryptWebPushPayload,
  sendPushNotification,
  sendPushToUser,
};
