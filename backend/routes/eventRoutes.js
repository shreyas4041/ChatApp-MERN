const express = require("express");
const { logEvent } = require("../services/eventLogService");
const { getClientIp } = require("../middleware/securityLogger");
const { apiLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

// Allows the React ErrorBoundary / WebRTC engine to log client errors to the admin site.
router.post("/client", apiLimiter, async (req, res) => {
  const { level, source, type, message, stack, path, meta } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ message: "Error message is required" });
  }

  await logEvent({
    level: ["info", "warn", "error", "critical"].includes(level) ? level : "error",
    source: source === "webrtc" ? "webrtc" : "client",
    type: typeof type === "string" ? type.slice(0, 80) : "client_error",
    message: message.slice(0, 2000),
    stack: typeof stack === "string" ? stack.slice(0, 8000) : undefined,
    ip: getClientIp(req),
    userAgent: req.headers["user-agent"],
    path: typeof path === "string" ? path.slice(0, 300) : undefined,
    meta: meta && typeof meta === "object" ? meta : undefined,
  });

  res.status(202).json({ recorded: true });
});

module.exports = router;
