const crypto = require("crypto");
const EventLog = require("../models/EventLog");

const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

const fingerprintOf = ({ source, type, message, stack, path, ip }) => {
  const firstFrame = (stack || "").split("\n").find((l) => l.includes("at ")) || "";
  // Security events are grouped per IP so a brute-force attempt stays visible.
  const key = [source, type, (message || "").slice(0, 160), firstFrame.trim(), source === "security" ? `${path || ""}|${ip || ""}` : ""].join("|");
  return crypto.createHash("sha1").update(key).digest("hex");
};

/**
 * Records one event for the admin site. Never throws: logging must not be
 * able to break the request that is being logged.
 */
const logEvent = async (event) => {
  try {
    const entry = {
      level: "error",
      source: "server",
      ...event,
      message: String(event.message || "").slice(0, 2000),
      stack: event.stack ? String(event.stack).slice(0, 8000) : undefined,
    };
    entry.fingerprint = fingerprintOf(entry);

    const since = new Date(Date.now() - DEDUPE_WINDOW_MS);
    const existing = await EventLog.findOneAndUpdate(
      { fingerprint: entry.fingerprint, resolved: false, lastSeenAt: { $gte: since } },
      { $inc: { count: 1 }, $set: { lastSeenAt: new Date() } },
      { new: true },
    );
    const saved = existing || (await EventLog.create(entry));

    // Live feed for any admin who has the site open.
    if (!existing) {
      try {
        require("../socketSetup").getIo().to("admins").emit("admin:event", {
          _id: saved._id,
          level: saved.level,
          source: saved.source,
          type: saved.type,
          message: saved.message,
          createdAt: saved.createdAt,
        });
      } catch (e) {
        /* socket server not ready yet */
      }
    }
    return saved;
  } catch (err) {
    console.error("[eventLog] failed to record event:", err.message);
    return null;
  }
};

// Convenience for catch blocks.
const logError = (source, type, err, extra = {}) =>
  logEvent({ level: "error", source, type, message: err?.message || String(err), stack: err?.stack, ...extra });

module.exports = { logEvent, logError };
