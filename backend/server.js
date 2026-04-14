const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const connectDB = require("./config/db");
const config = require("./config");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const messageRoutes = require("./routes/messageRoutes");
const Message = require("./models/Message");
const User = require("./models/User");
const conversationRoutes = require("./routes/conversationRoutes");
const friendRequestRoutes = require("./routes/friendRequestRoutes");
const fileRoutes = require("./routes/fileRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const path = require("path");
require("dotenv").config();
const Conversation = require("./models/Conversation");
const Notification = require("./models/Notification");
const { setIo } = require("./socketSetup");

connectDB();

const app = express();

app.use(helmet());

const corsOptions = {
  origin: process.env.FRONTEND_URL || [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  preflightContinue: false,
  optionsSuccessStatus: 204,
};
app.use(cors(corsOptions));

app.use(morgan("dev"));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per 15 minutes
  message: { error: "Too many login attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api/auth", authLimiter);
app.use("/api", apiLimiter);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/friend-requests", friendRequestRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/notifications", notificationRoutes);

const server = http.createServer(app);

let io;
const initSocket = () => {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
      ],
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
      credentials: true,
      transports: ["websocket", "polling"],
      allowEIO3: true,
      allowUpgrades: true,
      pingTimeout: 60000,
      pingInterval: 25000,
      maxHttpBufferSize: 1e8,
      perMessageDeflate: {
        threshold: 1024,
      },
      allowRequest: (req, callback) => {
        callback(null, true);
      },
      transports: ["websocket", "polling"],
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.query.token;
    const userId = socket.handshake.query.userId;

    console.log("Socket auth attempt - userId:", userId, "has token:", !!token);
    
    if (!token) {
      console.warn("Socket connection without token, userId:", userId);
      return next(new Error("Authentication error: No token provided"));
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
      if (err) {
        console.warn("Socket JWT verify error:", err.message);
        return next(new Error("Authentication error: Invalid token"));
      }

      if (decoded.id !== userId) {
        console.warn("Socket token mismatch:", decoded.id, "vs", userId);
        return next(new Error("Authentication error: Token mismatch"));
      }

      socket.userId = userId;
      socket.authenticated = true;
      console.log("Socket authenticated for user:", userId);
      next();
    });
  });

  setIo(io);

  let onlineUsers = {};
  let userSocketMap = {};
  let usersInCall = new Set();
  const activeCallTimers = new Map();
  const CALL_TIMEOUT_DURATION = 45000;
  io.on("connection", (socket) => {
    if (!socket.authenticated) {
      console.warn(`Unauthenticated connection attempt: ${socket.id}`);
      socket.disconnect(true);
      return;
    }

    console.log("Authenticated client connected:", socket.id);
    const userId = socket.userId;

    if (userId) {
      console.log(`Socket ${socket.id} authenticated with userId: ${userId}`);
      socket.join(userId);
      console.log(`Socket ${socket.id} joined user room ${userId}`);

      // Add socket ID to the user's map
      if (!userSocketMap[userId]) {
        userSocketMap[userId] = [];
      }
      if (!userSocketMap[userId].includes(socket.id)) {
        userSocketMap[userId].push(socket.id);
      }
      // Update user status (online) if this is the first socket for this user
      if (userSocketMap[userId].length === 1) {
        User.findByIdAndUpdate(userId, { online: true, lastSeen: new Date() })
          .then(() => {
            // Notify other users about status change (exclude this user's sockets)
            socket.broadcast.emit("userStatusChanged", {
              userId,
              online: true,
            });
            console.log(`User ${userId} is now online.`);
          })
          .catch((err) =>
            console.error("Error updating user online status:", err),
          );
      }
    } else {
      console.warn(
        `Socket connected without userId query parameter: ${socket.id}. Disconnecting.`,
      );
      socket.disconnect(true); // Disconnect sockets without a user ID
      return; // Stop processing for this socket
    }
    socket.on("userOnline", async (userId) => {
      if (userId) {
        onlineUsers[socket.id] = userId;
        try {
          await User.findByIdAndUpdate(userId, {
            online: true,
            lastSeen: new Date(),
          });
          socket.broadcast.emit("userStatusChanged", { userId, online: true });
          console.log(`User ${userId} is online. Socket ID: ${socket.id}`);
        } catch (err) {
          console.error("Error updating user online status:", err);
        }
      }
    });

    // Handle private messages (legacy, not used in conversation-based setup)
    socket.on("privateMessage", async (data) => {
      const { senderId, receiverId, content } = data;
      console.log(`Message from ${senderId} to ${receiverId}: ${content}`);

      try {
        const message = new Message({
          sender: senderId,
          receiver: receiverId,
          content: content,
        });
        await message.save();

        const receiverSocketIds = Object.keys(onlineUsers).filter(
          (socketId) => onlineUsers[socketId] === receiverId,
        );

        const populatedMessage = await Message.findById(message._id)
          .populate("sender", "username avatar")
          .populate("receiver", "username avatar");

        receiverSocketIds.forEach((socketId) => {
          io.to(socketId).emit("newMessage", populatedMessage);
        });
        socket.emit("newMessage", populatedMessage);
      } catch (error) {
        console.error("Error saving/sending message:", error);
        socket.emit("messageError", { message: "Failed to send message" });
      }
    });

    // Join a conversation room
    socket.on("joinConversation", (conversationId) => {
      socket.join(conversationId);
      console.log(
        `User ${onlineUsers[socket.id]} joined conversation ${conversationId}`,
      );
    });

    socket.on("leaveConversation", (conversationId) => {
      socket.leave(conversationId);
      console.log(
        `User ${onlineUsers[socket.id]} left conversation ${conversationId}`,
      );
    });

    socket.on("sendMessage", async (data) => {
      const {
        senderId,
        conversationId,
        content,
        type = "text",
        fileUrl,
        fileName,
        fileSize,
        mimeType,
      } = data;
      console.log(`Message from ${senderId} in conversation ${conversationId}`);

      if (!senderId || !conversationId || (!content && type === "text")) {
        return socket.emit("messageError", {
          message: "Missing required message data.",
        });
      }

      try {
        const sender = await User.findById(senderId);
        const conversation =
          await Conversation.findById(conversationId).populate("members");

        for (const member of conversation.members) {
          if (
            member._id.toString() !== senderId &&
            member.blockedUsers.includes(senderId)
          ) {
            socket.emit("messageError", {
              message: "You are blocked by this user",
            });
            return;
          }
        }

        let messageData = {
          sender: senderId,
          conversation: conversationId,
          content: content,
          type: type,
          readBy: [senderId],
          ...(type !== "text" &&
            fileUrl && { fileUrl, fileName, fileSize, mimeType }),
        };

        const message = new Message(messageData);
        await message.save();

        await Conversation.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
        });

        const populatedMessage = await Message.findById(message._id)
          .populate("sender", "username avatar email")
          .populate("conversation", "members name isGroupChat");

        io.to(conversationId).emit("newMessage", populatedMessage);

        const otherMembers = populatedMessage.conversation.members.filter(
          (member) => member._id.toString() !== senderId.toString(),
        );

        for (const member of otherMembers) {
          let notificationContent;
          let messageSnippet = populatedMessage.content || "Sent an attachment";
          if (messageSnippet.length > 50)
            messageSnippet = messageSnippet.substring(0, 47) + "...";

          if (populatedMessage.conversation.isGroupChat) {
            notificationContent = `${populatedMessage.sender.username}: ${messageSnippet}`;
          } else {
            notificationContent = `${populatedMessage.sender.username}: ${messageSnippet}`;
          }

          const notification = await Notification.create({
            recipient: member._id,
            type: "newMessage",
            content: notificationContent,
            relatedEntity: populatedMessage.conversation._id,
            relatedUser: senderId,
          });
          console.log(
            "Created newMessage notification for",
            member._id.toString(),
          );

          io.to(member._id.toString()).emit("newNotification", notification);
          console.log(
            `Emitted 'newNotification' (newMessage) to user room: ${member._id.toString()}`,
          );
        }
      } catch (error) {
        console.error("Error saving/sending message:", error);
        socket.emit("messageError", { message: "Failed to send message" });
      }
    });

    socket.on("typing", ({ conversationId, isTyping }) => {
      const userId = onlineUsers[socket.id];
      if (!userId) return;
      if (isTyping) {
        socket
          .to(conversationId)
          .emit("typing", { conversationId, userId: userId, isTyping });
      } else {
        socket
          .to(conversationId)
          .emit("typing", { conversationId, userId: userId, isTyping });
      }
      // socket.to(conversationId).emit("typing", {
      //   conversationId,
      //   userId: onlineUsers[socket.id],
      //   isTyping,
      // });
    });

    socket.on("stopTyping", ({ conversationId, userId }) => {
      // const userId = onlineUsers[socket.id];
      if (!userId) return;
      socket
        .to(conversationId)
        .emit("stopTyping", { conversationId, userId: userId });
    });

    socket.on("forwardMessage", async (data) => {
      const {
        originalMessageContent,
        originalSenderId,
        newConversationId,
        forwarderId,
        type,
        fileUrl,
        fileName,
        mimeType,
      } = data;
      try {
        let messageData = {
          sender: forwarderId,
          conversation: newConversationId,
          content: originalMessageContent,
          isForwarded: true,
          originalSender: originalSenderId,
          type: type || "text",
          readBy: [forwarderId],
        };

        if (type !== "text" && fileUrl) {
          messageData.fileUrl = fileUrl;
          messageData.fileName = fileName;
          messageData.mimeType = mimeType;
        }

        const message = new Message(messageData);
        await message.save();
        await Conversation.findByIdAndUpdate(newConversationId, {
          lastMessage: message._id,
        });

        const populatedMessage = await Message.findById(message._id)
          .populate("sender", "username avatar email")
          .populate("originalSender", "username avatar email")
          .populate("conversation");

        io.to(newConversationId).emit("newMessage", populatedMessage);
      } catch (error) {
        console.error("Error forwarding message:", error);
        socket.emit("messageError", { message: "Failed to forward message" });
      }
    });

    // --- WebRTC Signaling Events ---
    socket.on("callUser", async (data) => {
      const callerId = userId; // The user initiating the call is the one connected to this socket
      const calleeId = data.userToCallId; // The user being called
      const callerInfo = data.from; // Caller's display info (should match currentUser on frontend)
      const initialOffer = data.signalData; // The initial offer SDP

      console.log(`User ${callerId} is calling user ${calleeId}`);

      if (!calleeId || !callerId || !callerInfo || !initialOffer) {
        console.warn(`callUser event missing data from socket ${socket.id}.`);
        io.to(callerId).emit("callError", {
          message: "Call request missing data.",
        });
        return;
      }

      // Prevent calling self
      if (callerId === calleeId) {
        console.warn(`User ${callerId} attempted to call themselves.`);
        io.to(callerId).emit("callError", { message: "Cannot call yourself." });
        return;
      }

      // Check if recipient is online
      let calleeSockets = userSocketMap[calleeId];
      if (!calleeSockets || calleeSockets.length === 0) {
        console.log(
          `User ${calleeId} is offline. Notifying caller ${callerId}.`,
        );
        // Send userOffline event to the caller's room
        // CORRECTED: Send only the callee's ID back in the 'from' field
        io.to(callerId).emit("userOffline", {
          from: { _id: calleeId }, // Frontend will look up user info using this ID
        });
        return;
      }

      // Check if recipient is already in a call
      if (usersInCall.has(calleeId)) {
        console.log(`User ${calleeId} is busy. Notifying caller ${callerId}.`);
        // Emit busy signal back to the caller's room
        // CORRECTED: Send only the callee's ID back in the 'from' field
        io.to(callerId).emit("userBusy", {
          from: { _id: calleeId }, // Frontend will look up user info using this ID
        });
        return;
      }

      // Check if caller is already in a call (should be handled client-side too, but double check)
      if (usersInCall.has(callerId)) {
        console.warn(
          `Caller ${callerId} attempted to call while already in a call.`,
        );
        io.to(callerId).emit("callError", {
          message: "You are already in a call.",
        });
        return;
      }

      // --- Call Initiation Successful ---
      console.log(
        `Initiating call from ${callerId} to ${calleeId}. Emitting 'incomingCall'.`,
      );

      // Mark both users as 'in call'
      usersInCall.add(callerId);
      usersInCall.add(calleeId);

      // Start timeout timer for this call attempt
      const timeoutTimer = setTimeout(() => {
        console.log(`Call from ${callerId} to ${calleeId} timed out.`);
        // Clean up state
        usersInCall.delete(callerId);
        usersInCall.delete(calleeId);
        activeCallTimers.delete(callerId); // Remove timer from map

        // Notify both users about the timeout
        // CORRECTED: Send both IDs, frontend gets user info from state
        const timeoutData = { callerId, calleeId }; // Data contains both IDs
        io.to(callerId).emit("callTimeout", timeoutData);
        io.to(calleeId).emit("callTimeout", timeoutData);
        console.log(`Emitted callTimeout to ${callerId} and ${calleeId}.`);
      }, CALL_TIMEOUT_DURATION); // Use the constant

      // Store the timer ID associated with the caller
      activeCallTimers.set(callerId, { calleeId, timerId: timeoutTimer });

      // Emit 'incomingCall' to ALL sockets of the recipient
      calleeSockets = userSocketMap[calleeId]; // Re-get sockets just in case
      if (calleeSockets && calleeSockets.length > 0) {
        calleeSockets.forEach((calleeSocketId) => {
          io.to(calleeSocketId).emit("incomingCall", {
            signal: initialOffer, // Send the initial offer SDP
            from: callerInfo, // Send the caller's display info (username, avatar, etc.) provided by frontend
          });
          console.log(
            `Emitted 'incomingCall' to socket ${calleeSocketId} (User ${calleeId}).`,
          );
        });
      } else {
        // This case should ideally not be reached due to the earlier check, but defensive
        console.warn(
          `Callee ${calleeId} was online but has no sockets when trying to emit incomingCall.`,
        );
        io.to(callerId).emit("userOffline", { from: { _id: calleeId } }); // Notify caller again
        // Clean up state
        usersInCall.delete(callerId);
        usersInCall.delete(calleeId);
        if (activeCallTimers.has(callerId)) {
          clearTimeout(activeCallTimers.get(callerId).timerId);
          activeCallTimers.delete(callerId);
        }
      }
    });
    // Handler for initial answer from recipient (frontend emits 'answerCall')
    socket.on("answerCall", (data) => {
      const answererId = userId; // The user answering is the one connected to this socket
      const callerId = data.to; // The user who initiated the call
      const answererInfo = data.from; // Answerer's display info (should match currentUser on frontend)
      const initialAnswer = data.signalData; // The initial answer SDP

      console.log(
        `User ${answererId} is answering call from user ${callerId}.`,
      );

      if (!callerId || !answererId || !answererInfo || !initialAnswer) {
        console.warn(`answerCall event missing data from socket ${socket.id}.`);
        io.to(answererId).emit("callError", {
          message: "Answer data missing.",
        });
        return;
      }

      // Check if the call attempt is still valid (not timed out or ended already)
      const callTimerInfo = activeCallTimers.get(callerId);
      if (!callTimerInfo || callTimerInfo.calleeId !== answererId) {
        console.warn(
          `Answer received for invalid/expired call. Answerer: ${answererId}, Caller: ${callerId}`,
        );
        // Notify the answerer that the call is no longer active
        io.to(answererId).emit("callEnded", { from: { _id: callerId } }); // Use callEnded or a specific 'callExpired'
        return;
      }

      // Clear the call timeout timer now that the call is answered
      clearTimeout(callTimerInfo.timerId);
      activeCallTimers.delete(callerId); // Remove timer from map

      // Mark both users as 'in call' (already done in callUser, but defensive)
      usersInCall.add(callerId);
      usersInCall.add(answererId);

      // Find sockets for the caller
      const callerSockets = userSocketMap[callerId];

      if (callerSockets && callerSockets.length > 0) {
        console.log(`Emitting 'callAccepted' to caller ${callerId} sockets.`);
        callerSockets.forEach((callerSocketId) => {
          io.to(callerSocketId).emit("callAccepted", {
            signal: initialAnswer, // Send the initial answer SDP
            from: answererInfo, // Send the answerer's display info
          });
        });
        console.log(`Call from ${callerId} answered by ${answererId}.`);
      } else {
        console.warn(
          `Answer received, but caller ${callerId} is offline or unreachable.`,
        );
        // Notify the answerer that the caller is gone
        io.to(answererId).emit("callEnded", { from: { _id: callerId } });
        // Clean up state - remove both from inCall set
        usersInCall.delete(answererId);
        usersInCall.delete(callerId); // Attempt to remove caller too
      }
    });

    // Handler for generic signal exchange (renegotiation offers/answers, potentially candidates)
    socket.on("signal", (data) => {
      const senderId = userId; // The user sending the signal
      const receiverId = data.to; // The user receiving the signal
      const signalData = data.signalData; // The SDP or candidate data

      // Basic check: ensure both users are still marked as 'in call' before relaying signals?
      // This can prevent late signals from closed connections causing issues.
      if (!usersInCall.has(senderId) || !usersInCall.has(receiverId)) {
        console.warn(
          `Signal received from ${senderId} to ${receiverId}, but one or both not in 'inCall' set. Ignoring.`,
        );
        // Optionally notify sender?
        return;
      }

      const receiverSockets = userSocketMap[receiverId];
      if (receiverSockets && receiverSockets.length > 0) {
        // Relay the signal to all sockets of the recipient
        receiverSockets.forEach((receiverSocketId) => {
          io.to(receiverSocketId).emit("signal", {
            signalData: signalData,
            from: { _id: senderId }, // Only need sender ID for routing on client side
          });
        });
      } else {
        console.warn(
          `Signal destination user ${receiverId} offline or unreachable from sender ${senderId}. Ignoring.`,
        );
        // Optionally notify sender? e.g. 'peerUnreachableDuringCall'
      }
    });

    // Handler for ICE candidates (alternative or part of 'signal' handler)
    // If candidates are sent via 'signal', this handler might be redundant.
    // If candidates are sent via a dedicated 'iceCandidate' event, use this.
    socket.on("iceCandidate", (data) => {
      const senderId = userId;
      const targetUserId = data.to;
      const candidate = data.candidate;

      if (!targetUserId || !senderId || !candidate) {
        console.warn(
          `iceCandidate event missing data from socket ${socket.id}.`,
        );
        return;
      }

      // Basic check: ensure both users are supposed to be in a call
      if (!usersInCall.has(targetUserId) || !usersInCall.has(senderId)) {
        console.warn(
          `ICE candidate received from ${senderId} to ${targetUserId}, but one or both not in 'inCall' set. Ignoring.`,
        );
        return; // Ignore candidate if users are not in an active call state
      }

      const targetSocketIds = userSocketMap[targetUserId];

      if (targetSocketIds && targetSocketIds.length > 0) {
        // Relay the candidate to all sockets of the target user
        targetSocketIds.forEach((targetSocketId) => {
          io.to(targetSocketId).emit("iceCandidate", {
            candidate: candidate,
            from: { _id: senderId }, // Only need sender ID for routing on client
          });
        });
      }
      // No else needed here, if user is offline, ICE candidates won't help anyway
    });

    // Handler for when a user explicitly ends the call (hang up, reject, cancel)
    socket.on("endCall", (data) => {
      const userEndingCallId = userId; // The user ending the call
      const otherUserId = data.to; // The ID of the user the call was with (peer)
      const fromInfo = data.from; // Info of the user who ended (should match currentUser)

      console.log(
        `User ${userEndingCallId} is ending call with ${otherUserId}.`,
      );

      // Check if this call attempt is still in the active timers map (means it was a pending call cancellation/rejection)
      const callTimerInfo = activeCallTimers.get(otherUserId); // Check if *other user* was the caller for this timer
      if (callTimerInfo && callTimerInfo.calleeId === userEndingCallId) {
        console.log("Clearing timeout timer for cancelled/rejected call.");
        clearTimeout(callTimerInfo.timerId);
        activeCallTimers.delete(otherUserId); // Remove timer from map
      } else {
        // If not in active timers, assume it was an established call or a call attempt where this user was the caller
        // If this user was the caller, their timer should be cleared too if it exists
        if (activeCallTimers.has(userEndingCallId)) {
          console.log("Clearing timeout timer for caller ending call.");
          clearTimeout(activeCallTimers.get(userEndingCallId).timerId);
          activeCallTimers.delete(userEndingCallId);
        }
      }

      // Remove both users from the 'in call' set
      usersInCall.delete(userEndingCallId);
      usersInCall.delete(otherUserId); // Attempt to remove the other user too

      // Notify the other user that the call has ended
      const otherUserSockets = userSocketMap[otherUserId];
      if (otherUserSockets && otherUserSockets.length > 0) {
        console.log(`Emitting 'callEnded' to user ${otherUserId} sockets.`);
        otherUserSockets.forEach((socketId) => {
          io.to(socketId).emit("callEnded", { from: fromInfo }); // Send info of who ended
        });
      }
      // No need to emit 'callEnded' back to the user who sent it, their client handles it locally.
    });

    socket.on("callRejected", (data) => {
      const rejecterId = onlineUsers[socket.id];
      const callerId = data.to; // The ID of the user who called

      if (!rejecterId || !callerId) {
        console.warn("callRejected event missing data.");
        usersInCall.delete(rejecterId);
        usersInCall.delete(callerId); // Attempt cleanup
        return;
      }
      console.log(
        `Call rejected by user ${rejecterId} for caller ${callerId}.`,
      );

      // Remove both users from the "in call" set
      usersInCall.delete(rejecterId);
      usersInCall.delete(callerId);

      // Notify the caller that the call was rejected
      const callerSocketIds = userSocketMap[callerId];
      if (callerSocketIds && callerSocketIds.length > 0) {
        console.log(
          `Emitting callRejected to caller ${callerId} sockets: ${callerSocketIds.join(
            ", ",
          )}`,
        );
        const rejecterInfo = data.from || {
          _id: rejecterId,
          username: "The user",
        }; // Use info from data or default
        callerSocketIds.forEach((socketId) => {
          io.to(socketId).emit("callRejected", { from: rejecterInfo });
        });
      }
      // No need to emit back to the rejecter
    });

    // Handle disconnection
    socket.on("disconnect", async (reason) => {
      const disconnectedUserId = userId; // The user who disconnected
      const disconnectedSocketId = socket.id;
      console.log(
        `Client disconnected: ${disconnectedSocketId} (User: ${
          disconnectedUserId || "unknown"
        }), Reason: ${reason}`,
      );

      if (disconnectedUserId) {
        // Remove socket ID from userSocketMap
        if (userSocketMap[disconnectedUserId]) {
          userSocketMap[disconnectedUserId] = userSocketMap[
            disconnectedUserId
          ].filter((id) => id !== disconnectedSocketId);
          // If no more sockets for this user, mark them offline
          if (userSocketMap[disconnectedUserId].length === 0) {
            delete userSocketMap[disconnectedUserId];
            // Update user status (offline)
            try {
              await User.findByIdAndUpdate(disconnectedUserId, {
                online: false,
                lastSeen: new Date(),
              });
              socket.broadcast.emit("userStatusChanged", {
                userId: disconnectedUserId,
                online: false,
                lastSeen: new Date(),
              });
              console.log(`User ${disconnectedUserId} is now offline.`);
            } catch (err) {
              console.error("Error updating user offline status:", err);
            }
          }
        }

        // If the disconnected user was a caller with a pending call timeout, clear the timer
        if (activeCallTimers.has(disconnectedUserId)) {
          console.log(
            `Disconnected caller ${disconnectedUserId} had a pending timeout. Clearing.`,
          );
          clearTimeout(activeCallTimers.get(disconnectedUserId).timerId);
          const calleeId = activeCallTimers.get(disconnectedUserId).calleeId;
          activeCallTimers.delete(disconnectedUserId);
          // Notify the callee that the caller disconnected
          if (userSocketMap[calleeId] && userSocketMap[calleeId].length > 0) {
            io.to(calleeId).emit("callEnded", {
              from: { _id: disconnectedUserId },
            }); // Use callEnded or 'callerDisconnected'
          }
        }

        // If the disconnected user was IN a call (connected), end the call for the other participant
        if (usersInCall.has(disconnectedUserId)) {
          console.log(
            `Disconnected user ${disconnectedUserId} was in a call. Attempting to end it for peer.`,
          );
          usersInCall.delete(disconnectedUserId); // Remove from set

          // Find the other participant. This requires storing active calls as pairs, not just a set.
          // Example: Map<userId, peerId> activeCalls = new Map();
          // When a call connects, activeCalls.set(user1, user2); activeCalls.set(user2, user1);
          // Here, look up the peerId: const peerId = activeCalls.get(disconnectedUserId);
          // Then delete activeCalls.delete(disconnectedUserId); activeCalls.delete(peerId);
          // And emit callEnded to peerId.

          // Without a Map of active calls, we can't reliably find the peer here.
          // The peer's RTCPeerConnection.oniceconnectionstatechange ('disconnected'/'failed')
          // will usually detect the disconnection and trigger client-side cleanup.
          // A simple approach might be to just rely on the client-side ICE state change.
          // A more robust approach requires tracking active calls as pairs on the backend.
          // For now, we'll just remove from the set and let the client detect the disconnection.
        }
        usersInCall.delete(disconnectedUserId); // Ensure they are removed from the set
      } else {
        console.warn(
          `Disconnected socket ${disconnectedSocketId} had no associated userId.`,
        );
      }
    });
  });

  return io;
};

initSocket();

const PORT = config.port;
server.listen(PORT, "0.0.0.0", () =>
  console.log(`Server running on port ${PORT}`),
);
