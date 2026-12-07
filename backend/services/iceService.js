const crypto = require("crypto");

const list = (value) =>
  (value || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

const DEFAULT_STUN = "stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302";
const TURN_TTL_SECONDS = 6 * 3600;

/**
 * STUN/TURN servers handed to the browser. STUN alone cannot connect people
 * behind strict firewalls or carrier NAT: configure a TURN server for that.
 *
 *   TURN_URLS=turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349
 *   TURN_SECRET=...                 (coturn "use-auth-secret": preferred,
 *                                    gives each user short-lived credentials)
 *   or TURN_USERNAME / TURN_CREDENTIAL for a fixed account
 */
const getIceServers = (userId) => {
  const servers = [{ urls: list(process.env.STUN_URLS || DEFAULT_STUN) }];
  const turnUrls = list(process.env.TURN_URLS);
  if (turnUrls.length === 0) return servers;

  if (process.env.TURN_SECRET) {
    const username = `${Math.floor(Date.now() / 1000) + TURN_TTL_SECONDS}:${userId}`;
    const credential = crypto
      .createHmac("sha1", process.env.TURN_SECRET)
      .update(username)
      .digest("base64");
    servers.push({ urls: turnUrls, username, credential });
  } else if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    servers.push({
      urls: turnUrls,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return servers;
};

module.exports = { getIceServers };
