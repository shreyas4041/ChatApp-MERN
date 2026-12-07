const { logEvent } = require("../services/eventLogService");
const { getClientIp } = require("./securityLogger");

// Must run after `protect`. Only users with role "admin" get through.
const requireAdmin = (req, res, next) => {
  if (req.user?.role === "admin") return next();

  logEvent({
    level: "warn",
    source: "security",
    type: "admin_access_denied",
    message: `${req.user?.username || "unknown"} tried to open ${req.originalUrl}`,
    user: req.user?._id,
    ip: getClientIp(req),
    path: req.originalUrl,
    method: req.method,
  });
  return res.status(403).json({ message: "Admin access required" });
};

module.exports = { requireAdmin };
