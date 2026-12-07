const AuditLog = require("../models/AuditLog");
const { getClientIp } = require("../middleware/securityLogger");

const audit = (req, action, { targetUser, summary, details } = {}) =>
  AuditLog.create({
    admin: req.user._id,
    action,
    targetUser,
    summary,
    details,
    ip: getClientIp(req),
  }).catch((err) => console.error("[audit] failed:", err.message));

module.exports = { audit };
