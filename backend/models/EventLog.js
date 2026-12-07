const mongoose = require("mongoose");

// Everything that goes wrong (or looks suspicious) lands here so admins can
// see it in one place: server errors, browser errors, socket/WebRTC problems,
// failed jobs and security events.
const eventLogSchema = new mongoose.Schema(
  {
    level: { type: String, enum: ["info", "warn", "error", "critical"], default: "error", index: true },
    source: {
      type: String,
      enum: ["server", "client", "socket", "security", "webrtc", "queue", "admin"],
      default: "server",
      index: true,
    },
    type: { type: String, required: true, index: true }, // e.g. "unhandled_error", "login_failed"
    message: { type: String, default: "", maxlength: 2000 },
    stack: { type: String, maxlength: 8000 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    ip: String,
    userAgent: { type: String, maxlength: 400 },
    method: String,
    path: String,
    statusCode: Number,
    meta: mongoose.Schema.Types.Mixed,
    // Identical problems are grouped: same fingerprint within a short window
    // increments `count` instead of creating a new row.
    fingerprint: { type: String, index: true },
    count: { type: Number, default: 1 },
    lastSeenAt: { type: Date, default: Date.now },
    resolved: { type: Boolean, default: false, index: true },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolvedAt: Date,
  },
  { timestamps: true },
);

eventLogSchema.index({ lastSeenAt: -1 });
// Old entries clean themselves up (default: 30 days since last seen).
eventLogSchema.index(
  { lastSeenAt: 1 },
  { expireAfterSeconds: (Number(process.env.EVENT_LOG_RETENTION_DAYS) || 30) * 24 * 3600 },
);

module.exports = mongoose.model("EventLog", eventLogSchema);
