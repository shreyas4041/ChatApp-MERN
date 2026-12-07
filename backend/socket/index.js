const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const config = require("../config");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const Session = require("../models/Session");
const { setIo } = require("../socketSetup");
const { logSecurityEvent } = require("../middleware/securityLogger");
const { buildCorsOrigin } = require("../config/cors");
const { getRestriction } = require("../utils/accountStatus");
const { canViewerSeePresence } = require("../utils/privacy");
const presence = require("./presence");
const { registerChatHandlers } = require("./chatHandlers");
const { registerCallHandlers } = require("./callHandlers");
const { registerMeetingHandlers } = require("./meetingHandlers");

const initSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: buildCorsOrigin(),
      methods: ["GET", "POST"],
      credentials: true,
    },
    // These options belong at the top level (they used to be nested in `cors`
    // where Socket.IO silently ignored them).
    transports: ["websocket", "polling"],
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6,
    allowRequest: (req, callback) => {
      if (
        config.isProduction &&
        req.headers["x-forwarded-proto"] &&
        req.headers["x-forwarded-proto"] !== "https"
      ) {
        logSecurityEvent("socket_insecure_transport_blocked", {
          proto: req.headers["x-forwarded-proto"],
        });
        return callback("HTTPS is required", false);
      }
      callback(null, true);
    },
  });

  // Auth: verify the JWT, make sure the user still exists, and bind the
  // socket to the *token's* user id. Handlers never trust ids sent by clients.
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error("Authentication error: No token provided"));

      const decoded = jwt.verify(token, config.jwtSecret);
      const claimedId = socket.handshake.query?.userId;
      if (claimedId && claimedId !== decoded.id) {
        return next(new Error("Authentication error: Token mismatch"));
      }

      // Same rule as the REST API: the session must still exist.
      const session = decoded.sid
        ? await Session.exists({ _id: decoded.sid, user: decoded.id })
        : null;
      if (!session) return next(new Error("Authentication error: Session revoked"));

      const user = await User.findById(decoded.id).select(
        "username avatar firstName lastName role accountStatus suspendedUntil banReason privacy friends",
      );
      if (!user) return next(new Error("Authentication error: User not found"));
      if (await getRestriction(user)) return next(new Error("Authentication error: Account restricted"));

      socket.userId = String(user._id);
      socket.sessionId = String(decoded.sid);
      socket.user = user;
      next();
    } catch (err) {
      logSecurityEvent("socket_auth_failed", { error: err.message });
      next(new Error("Authentication error: Invalid token"));
    }
  });

  setIo(io);

  io.on("connection", (socket) => {
    const userId = socket.userId;
    socket.join(userId);
    socket.join(`session:${socket.sessionId}`); // lets "log out this device" reach it
    if (socket.user.role === "admin") socket.join("admins"); // live error feed

    // Register every handler SYNCHRONOUSLY, before any await. Events a client
    // sends right after "connect" would otherwise be dropped.
    registerChatHandlers(io, socket);
    const callLifecycle = registerCallHandlers(io, socket);
    const meetingLifecycle = registerMeetingHandlers(io, socket);

    // Typing indicators use per-conversation rooms; join them in the background.
    Conversation.find({ members: userId })
      .select("_id")
      .then((conversations) => socket.join(conversations.map((c) => String(c._id))))
      .catch((err) => console.error("Failed to join conversation rooms:", err.message));

    const emitPresenceToOtherSockets = (onlineState, lastSeenValue) => {
      for (const [, targetSocket] of io.sockets.sockets) {
        if (targetSocket.userId === userId) continue;
        const canSeeOnline = canViewerSeePresence(
          socket.user,
          targetSocket.userId,
          "showOnlineStatus",
        );
        const canSeeLastSeen = canViewerSeePresence(
          socket.user,
          targetSocket.userId,
          "showLastSeen",
        );
        targetSocket.emit("userStatusChanged", {
          userId,
          online: canSeeOnline ? onlineState : false,
          ...(lastSeenValue !== undefined && {
            lastSeen: canSeeLastSeen ? lastSeenValue : null,
          }),
        });
      }
    };

    const socketCount = presence.addSocket(userId, socket.id);
    if (socketCount === 1) {
      User.findByIdAndUpdate(userId, { online: true, lastSeen: new Date() })
        .then(() => emitPresenceToOtherSockets(true))
        .catch((err) => console.error("Error updating online status:", err));
    }

    // Filter presenceSnapshot per viewer so users hiding online status stay hidden.
    const visibleOnlineIds = [];
    for (const onlineId of presence.onlineUserIds()) {
      if (onlineId === userId) {
        visibleOnlineIds.push(onlineId);
        continue;
      }
      const otherSock = [...io.sockets.sockets.values()].find((s) => s.userId === onlineId);
      if (!otherSock || canViewerSeePresence(otherSock.user, userId, "showOnlineStatus")) {
        visibleOnlineIds.push(onlineId);
      }
    }
    socket.emit("presenceSnapshot", { onlineUserIds: visibleOnlineIds });

    socket.on("disconnect", async () => {
      const remaining = presence.removeSocket(userId, socket.id);
      callLifecycle.onDisconnect(remaining === 0);
      meetingLifecycle.onDisconnect();

      if (remaining === 0) {
        const lastSeen = new Date();
        try {
          await User.findByIdAndUpdate(userId, { online: false, lastSeen });
          emitPresenceToOtherSockets(false, lastSeen);
        } catch (err) {
          console.error("Error updating offline status:", err);
        }
      }
    });
  });

  return io;
};

module.exports = { initSocket };
