const express = require("express");
const http = require("http");
const path = require("path");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const config = require("./config");
const connectDB = require("./config/db");
const { buildCorsOrigin } = require("./config/cors");
const User = require("./models/User");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const messageRoutes = require("./routes/messageRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const friendRequestRoutes = require("./routes/friendRequestRoutes");
const fileRoutes = require("./routes/fileRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const callRoutes = require("./routes/callRoutes");
const meetingRoutes = require("./routes/meetingRoutes");
const recordingRoutes = require("./routes/recordingRoutes");
const adminRoutes = require("./routes/adminRoutes");
const reportRoutes = require("./routes/reportRoutes");
const eventRoutes = require("./routes/eventRoutes");
const channelRoutes = require("./routes/channelRoutes");
const workspaceRoutes = require("./routes/workspaceRoutes");
const storyRoutes = require("./routes/storyRoutes");
const hookRoutes = require("./routes/hookRoutes");
const { sanitizeRequest } = require("./middleware/requestSanitizer");
const {
  securityAuditLogger,
  logSecurityEvent,
} = require("./middleware/securityLogger");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandlers");
const { apiLimiter } = require("./middleware/rateLimiters");
const { initSocket } = require("./socket");
const { startWorkers, stopWorkers } = require("./workers");
const { closeQueues, getQueueStats } = require("./queues");
const { startMessageScheduler, stopMessageScheduler } = require("./services/schedulerService");

// A bug in one async path must never take the whole server down.
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

const app = express();
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: { policy: "no-referrer" },
    hsts: config.isProduction
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
  }),
);

app.use(
  cors({
    origin: buildCorsOrigin(),
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
    optionsSuccessStatus: 204,
  }),
);

app.use(morgan(config.isProduction ? "combined" : "dev"));
app.use(securityAuditLogger);

app.use((req, res, next) => {
  if (
    config.isProduction &&
    !req.secure &&
    req.headers["x-forwarded-proto"] !== "https"
  ) {
    logSecurityEvent("insecure_transport_blocked", {}, req);
    return res.status(403).json({ message: "HTTPS is required in production." });
  }
  next();
});

app.use("/api", apiLimiter);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(sanitizeRequest);

app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    // Uploaded files must be displayed/downloaded, never executed as pages.
    setHeaders: (res) => {
      res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'");
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  }),
);

app.get("/api/health", async (req, res) => {
  const mongoose = require("mongoose");
  let queues;
  try {
    queues = await getQueueStats();
  } catch (err) {
    queues = { enabled: true, error: err.message };
  }
  res.json({
    status: "ok",
    mongo: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    queues,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/friend-requests", friendRequestRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/calls", callRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/recordings", recordingRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/channels", channelRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/stories", storyRoutes);
app.use("/api/hooks", hookRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

const server = http.createServer(app);

const promoteConfiguredAdmins = async () => {
  if (!config.adminEmails.length) return;
  await User.updateMany(
    { email: { $in: config.adminEmails }, role: { $ne: "admin" } },
    { $set: { role: "admin" } },
  );
};

const start = async () => {
  await connectDB();

  await User.updateMany({}, { online: false });
  await promoteConfiguredAdmins();
  console.log("Presence reset: marked all users offline on server startup.");

  initSocket(server);
  await startWorkers();
  startMessageScheduler();

  server.listen(config.port, "0.0.0.0", () =>
    console.log(`Server running on port ${config.port}`),
  );
};

const shutdown = async (signal) => {
  console.log(`${signal} received: shutting down gracefully...`);
  stopMessageScheduler();
  server.close();
  await stopWorkers().catch(() => {});
  await closeQueues().catch(() => {});
  process.exit(0);
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

if (require.main === module) {
  start().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

module.exports = { app, server, start, promoteConfiguredAdmins };
