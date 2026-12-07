require("dotenv").config();

const isProduction = process.env.NODE_ENV === "production";

if (!process.env.JWT_SECRET) {
  console.error("FATAL: JWT_SECRET is not set. Refusing to start.");
  process.exit(1);
}

const parseList = (value) =>
  (value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

module.exports = {
  appName: process.env.APP_NAME || "Vynora",
  env: process.env.NODE_ENV || "development",
  isProduction,
  port: process.env.PORT || 8080,
  mongoURI: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  // Comma separated list of allowed browser origins. Empty => allow any origin
  // in development, and none in production.
  allowedOrigins: parseList(process.env.FRONTEND_URL),
  // These accounts become admins automatically when the server starts.
  adminEmails: parseList(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
  // Optional: Sentry DSN for the server (errors still go to the admin site).
  sentryDsn: process.env.SENTRY_DSN || "",
  redis: {
    // Set REDIS_URL (e.g. redis://127.0.0.1:6379) to enable BullMQ.
    // When it is empty the queues run their jobs inline (no Redis needed).
    url: process.env.REDIS_URL || "",
    keyPrefix: process.env.REDIS_PREFIX || "orbit",
  },
  queues: {
    notificationRetentionDays:
      Number(process.env.NOTIFICATION_RETENTION_DAYS) || 30,
  },
};
