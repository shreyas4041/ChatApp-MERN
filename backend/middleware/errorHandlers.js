const { logSecurityEvent, getClientIp } = require("./securityLogger");
const { logEvent } = require("../services/eventLogService");

const notFoundHandler = (req, _res, next) => {
  const error = new Error("Route not found");
  error.statusCode = 404;
  next(error);
};

const errorHandler = (err, req, res, _next) => {
  const statusCode = err.statusCode || err.status || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    console.error(err);
    logEvent({
      level: statusCode >= 500 ? "error" : "warn",
      source: "server",
      type: "unhandled_error",
      message: `${err.name}: ${err.message}`,
      stack: err.stack,
      user: req.user?._id,
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"],
      method: req.method,
      path: req.originalUrl,
      statusCode,
    });
  }

  const safeMessage = isServerError
    ? "Internal server error"
    : err.publicMessage || err.message || "Request failed";

  res.status(statusCode).json({ message: safeMessage });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
