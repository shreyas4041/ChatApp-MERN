const getClientIp = (req) => {
  const forwardedFor = req.headers["x-forwarded-for"];

  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    return forwardedFor.split(",")[0].trim();
  }

  return req.ip || req.socket?.remoteAddress || "unknown";
};

const logSecurityEvent = (event, details = {}, req = null) => {
  const payload = {
    event,
    time: new Date().toISOString(),
    ...(req
      ? {
          method: req.method,
          path: req.originalUrl,
          ip: getClientIp(req),
          userId: req.user?._id || req.userId || null,
        }
      : {}),
    ...details,
  };

  console.warn(`[SECURITY] ${JSON.stringify(payload)}`);

  // Persist for the admin site. "request_outcome" would duplicate everything
  // else, so it stays console-only. Lazy require: avoids a circular import.
  if (event !== "request_outcome") {
    const level = /error|failed_error|unhandled/.test(event)
      ? "error"
      : /login_failed|rate_limit|blocked|rejected/.test(event)
        ? "warn"
        : "info";
    require("../services/eventLogService").logEvent({
      level,
      source: "security",
      type: event,
      message: details.error || details.errorMessage || event.replace(/_/g, " "),
      user: req?.user?._id,
      ip: req ? getClientIp(req) : undefined,
      userAgent: req?.headers?.["user-agent"],
      method: req?.method,
      path: req?.originalUrl,
      meta: details,
    });
  }
};

const securityAuditLogger = (req, res, next) => {
  res.on("finish", () => {
    if ([401, 403, 429].includes(res.statusCode) || res.statusCode >= 500) {
      logSecurityEvent(
        "request_outcome",
        { statusCode: res.statusCode },
        req,
      );
    }
  });

  next();
};

module.exports = {
  getClientIp,
  logSecurityEvent,
  securityAuditLogger,
};
