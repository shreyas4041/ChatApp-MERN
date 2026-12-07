const User = require("../models/User");
const Report = require("../models/Report");
const EventLog = require("../models/EventLog");
const AuditLog = require("../models/AuditLog");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Meeting = require("../models/Meeting");
const {
  suspendUser,
  banUser,
  restoreUser,
  warnUser,
  revokeAllSessions,
} = require("../services/accountActionService");
const { audit } = require("../services/auditService");
const { escapeRegex, isValidObjectId } = require("../utils/validation");

const ADMIN_USER_FIELDS =
  "firstName lastName username email phone avatar role accountStatus suspendedUntil banReason online lastSeen lastLoginAt lastLoginIp createdAt";

// GET /api/admin/overview
exports.getOverview = async (_req, res) => {
  const [
    totalUsers,
    onlineUsers,
    suspendedUsers,
    bannedUsers,
    openReports,
    totalReports,
    unresolvedErrors,
    totalConversations,
    totalMessages,
    liveMeetings,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ online: true }),
    User.countDocuments({ accountStatus: "suspended" }),
    User.countDocuments({ accountStatus: "banned" }),
    Report.countDocuments({ status: { $in: ["open", "reviewing"] } }),
    Report.countDocuments({}),
    EventLog.countDocuments({ resolved: false, level: { $in: ["error", "critical"] } }),
    Conversation.countDocuments({}),
    Message.countDocuments({}),
    Meeting.countDocuments({ status: "live" }),
  ]);

  res.json({
    users: { total: totalUsers, online: onlineUsers, suspended: suspendedUsers, banned: bannedUsers },
    reports: { open: openReports, total: totalReports },
    errors: { unresolved: unresolvedErrors },
    activity: { conversations: totalConversations, messages: totalMessages, liveMeetings },
  });
};

// GET /api/admin/users?q=&status=&role=&page=&limit=
exports.listUsers = async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const status = req.query.status;
  const role = req.query.role;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);

  const filter = {};
  if (["active", "suspended", "banned"].includes(status)) filter.accountStatus = status;
  if (["user", "admin"].includes(role)) filter.role = role;
  if (q) {
    const pattern = new RegExp(escapeRegex(q.slice(0, 60)), "i");
    filter.$or = [
      { username: pattern },
      { email: pattern },
      { firstName: pattern },
      { lastName: pattern },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(ADMIN_USER_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  res.json({ users, total, page, limit });
};

// PUT /api/admin/users/:userId/suspend  { hours?, reason? }
exports.suspendAccount = async (req, res) => {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Invalid user ID" });
  if (String(userId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot suspend your own account." });
  }

  const target = await User.findById(userId).select(ADMIN_USER_FIELDS);
  if (!target) return res.status(404).json({ message: "User not found" });

  const hours = Number(req.body?.hours);
  const until = Number.isFinite(hours) && hours > 0
    ? new Date(Date.now() + hours * 3600 * 1000)
    : null;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";

  const revokedSessions = await suspendUser(userId, { until, reason });
  await audit(req, "user.suspend", {
    targetUser: userId,
    summary: `Suspended @${target.username}${until ? ` for ${hours}h` : " indefinitely"}`,
    details: { until, reason, revokedSessions },
  });

  const updated = await User.findById(userId).select(ADMIN_USER_FIELDS);
  res.json({ user: updated, revokedSessions });
};

// PUT /api/admin/users/:userId/ban  { reason? }
exports.banAccount = async (req, res) => {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Invalid user ID" });
  if (String(userId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot ban your own account." });
  }

  const target = await User.findById(userId).select(ADMIN_USER_FIELDS);
  if (!target) return res.status(404).json({ message: "User not found" });

  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 500) : "";
  const revokedSessions = await banUser(userId, reason);
  await audit(req, "user.ban", {
    targetUser: userId,
    summary: `Banned @${target.username}`,
    details: { reason, revokedSessions },
  });

  const updated = await User.findById(userId).select(ADMIN_USER_FIELDS);
  res.json({ user: updated, revokedSessions });
};

// PUT /api/admin/users/:userId/restore
exports.restoreAccount = async (req, res) => {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Invalid user ID" });

  const target = await User.findById(userId).select("username");
  if (!target) return res.status(404).json({ message: "User not found" });

  await restoreUser(userId);
  await audit(req, "user.restore", {
    targetUser: userId,
    summary: `Restored @${target.username} to active`,
  });

  const updated = await User.findById(userId).select(ADMIN_USER_FIELDS);
  res.json({ user: updated });
};

// PUT /api/admin/users/:userId/role  { role: "admin" | "user" }
exports.updateUserRole = async (req, res) => {
  const { userId } = req.params;
  const role = req.body?.role;
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Invalid user ID" });
  if (!["admin", "user"].includes(role)) return res.status(400).json({ message: "Invalid role" });
  if (String(userId) === String(req.user._id) && role !== "admin") {
    return res.status(400).json({ message: "You cannot remove your own admin role." });
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { role },
    { new: true },
  ).select(ADMIN_USER_FIELDS);
  if (!updated) return res.status(404).json({ message: "User not found" });

  await audit(req, "user.role", {
    targetUser: userId,
    summary: `Set @${updated.username} role to ${role}`,
    details: { role },
  });
  res.json({ user: updated });
};

// POST /api/admin/users/:userId/warn  { message }
exports.warnAccount = async (req, res) => {
  const { userId } = req.params;
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Invalid user ID" });
  if (!message) return res.status(400).json({ message: "Warning message is required." });

  const target = await User.findById(userId).select("username");
  if (!target) return res.status(404).json({ message: "User not found" });

  await warnUser(userId, message, req.user._id);
  await audit(req, "user.warn", {
    targetUser: userId,
    summary: `Warned @${target.username}`,
    details: { message },
  });
  res.json({ message: "Warning sent." });
};

// POST /api/admin/users/:userId/revoke-sessions
exports.forceLogoutUser = async (req, res) => {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) return res.status(400).json({ message: "Invalid user ID" });
  const target = await User.findById(userId).select("username");
  if (!target) return res.status(404).json({ message: "User not found" });

  const count = await revokeAllSessions(userId);
  await audit(req, "user.revoke_sessions", {
    targetUser: userId,
    summary: `Revoked ${count} session(s) for @${target.username}`,
  });
  res.json({ revokedSessions: count });
};

// GET /api/admin/reports?status=&reason=
exports.listReports = async (req, res) => {
  const filter = {};
  if (["open", "reviewing", "resolved", "dismissed"].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (Report.REASONS.includes(req.query.reason)) {
    filter.reason = req.query.reason;
  }

  const reports = await Report.find(filter)
    .populate("reporter", "username firstName lastName avatar email")
    .populate("reported", "username firstName lastName avatar email accountStatus")
    .populate("handledBy", "username")
    .sort({ createdAt: -1 })
    .limit(100);

  res.json(reports);
};

// PUT /api/admin/reports/:reportId  { status, resolutionNote?, action? }
exports.handleReport = async (req, res) => {
  const { reportId } = req.params;
  if (!isValidObjectId(reportId)) return res.status(400).json({ message: "Invalid report ID" });

  const report = await Report.findById(reportId);
  if (!report) return res.status(404).json({ message: "Report not found" });

  const { status, resolutionNote, action, warnMessage, suspendHours } = req.body || {};
  if (status && !["open", "reviewing", "resolved", "dismissed"].includes(status)) {
    return res.status(400).json({ message: "Invalid report status" });
  }

  if (status) report.status = status;
  if (typeof resolutionNote === "string") report.resolutionNote = resolutionNote.slice(0, 1000);
  report.handledBy = req.user._id;
  report.handledAt = new Date();
  await report.save();

  if (action === "warn" && warnMessage) {
    await warnUser(report.reported, warnMessage, req.user._id);
  } else if (action === "suspend") {
    const hours = Number(suspendHours) || 24;
    await suspendUser(report.reported, {
      until: new Date(Date.now() + hours * 3600 * 1000),
      reason: resolutionNote || `Report (${report.reason})`,
    });
  } else if (action === "ban") {
    await banUser(report.reported, resolutionNote || `Report (${report.reason})`);
  }

  await audit(req, "report.handle", {
    targetUser: report.reported,
    summary: `Report ${report._id} -> ${report.status}${action ? ` (${action})` : ""}`,
    details: { reportId: report._id, status: report.status, action, resolutionNote },
  });

  const populated = await Report.findById(report._id)
    .populate("reporter", "username firstName lastName avatar email")
    .populate("reported", "username firstName lastName avatar email accountStatus")
    .populate("handledBy", "username");

  res.json(populated);
};

// GET /api/admin/events?level=&source=&resolved=
exports.listEvents = async (req, res) => {
  const filter = {};
  if (["info", "warn", "error", "critical"].includes(req.query.level)) filter.level = req.query.level;
  if (["server", "client", "socket", "security", "webrtc", "queue", "admin"].includes(req.query.source)) {
    filter.source = req.query.source;
  }
  if (req.query.resolved === "true") filter.resolved = true;
  if (req.query.resolved === "false") filter.resolved = false;

  const events = await EventLog.find(filter)
    .populate("user", "username email")
    .populate("resolvedBy", "username")
    .sort({ lastSeenAt: -1 })
    .limit(150);

  res.json(events);
};

// PUT /api/admin/events/:eventId/resolve
exports.toggleResolveEvent = async (req, res) => {
  const { eventId } = req.params;
  if (!isValidObjectId(eventId)) return res.status(400).json({ message: "Invalid event ID" });

  const event = await EventLog.findById(eventId);
  if (!event) return res.status(404).json({ message: "Event not found" });

  event.resolved = req.body?.resolved !== undefined ? Boolean(req.body.resolved) : !event.resolved;
  event.resolvedBy = event.resolved ? req.user._id : undefined;
  event.resolvedAt = event.resolved ? new Date() : undefined;
  await event.save();

  res.json(event);
};

// POST /api/admin/events/resolve-all
exports.resolveAllEvents = async (req, res) => {
  const result = await EventLog.updateMany(
    { resolved: false },
    { $set: { resolved: true, resolvedBy: req.user._id, resolvedAt: new Date() } },
  );
  await audit(req, "events.resolve_all", {
    summary: `Marked ${result.modifiedCount} event(s) resolved`,
  });
  res.json({ modifiedCount: result.modifiedCount });
};

// GET /api/admin/audit
exports.listAuditLogs = async (_req, res) => {
  const logs = await AuditLog.find({})
    .populate("admin", "username avatar")
    .populate("targetUser", "username avatar")
    .sort({ createdAt: -1 })
    .limit(100);
  res.json(logs);
};
