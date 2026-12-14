const crypto = require("crypto");

const isSfuConfigured = () =>
  Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);

const base64url = (input) =>
  Buffer.from(typeof input === "string" ? input : JSON.stringify(input)).toString("base64url");

/**
 * Issues a LiveKit-compatible HS256 JWT when LIVEKIT_* env vars are set,
 * otherwise returns mesh fallback metadata so meetings work out of the box.
 */
const createSfuSession = (roomCode, user) => {
  if (!isSfuConfigured()) {
    return {
      mode: "mesh",
      maxParticipants: null, // no limit on how many people can join
      configured: false,
      roomName: roomCode,
    };
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url({ alg: "HS256", typ: "JWT" });
  const payload = base64url({
    exp: now + 6 * 3600,
    iss: process.env.LIVEKIT_API_KEY,
    nbf: now,
    sub: String(user._id),
    name: user.username,
    video: {
      room: roomCode,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
    },
  });
  const sig = crypto
    .createHmac("sha256", process.env.LIVEKIT_API_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return {
    mode: "sfu",
    configured: true,
    url: process.env.LIVEKIT_URL,
    token: `${header}.${payload}.${sig}`,
    roomName: roomCode,
    maxParticipants: Number(process.env.SFU_MAX_PARTICIPANTS) || 100,
  };
};

module.exports = { isSfuConfigured, createSfuSession };
