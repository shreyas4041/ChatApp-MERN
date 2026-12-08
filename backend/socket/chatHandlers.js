const { createAndBroadcastMessage } = require("../services/messageService");
const Conversation = require("../models/Conversation");
const { isValidObjectId } = require("../utils/validation");

// "html" is intentionally NOT accepted from clients: it is rendered as raw
// markup on the receiving side.
const CLIENT_MESSAGE_TYPES = [
  "text",
  "image",
  "video",
  "audio",
  "file",
  "gif",
  "sticker",
  "location",
  "contact",
];
const MAX_CONTENT_LENGTH = 5000;

const isSafeUploadUrl = (url) =>
  typeof url === "string" &&
  url.startsWith("/uploads/") &&
  !url.includes("..") &&
  url.length < 500;

const isSafeMediaUrl = (url) =>
  isSafeUploadUrl(url) ||
  (typeof url === "string" && /^https:\/\/[^\s]+$/i.test(url) && url.length < 500);

// Tiny per-socket token bucket so one client cannot flood a conversation.
const createRateLimiter = (maxEvents, windowMs) => {
  let stamps = [];
  return () => {
    const now = Date.now();
    stamps = stamps.filter((t) => now - t < windowMs);
    if (stamps.length >= maxEvents) return false;
    stamps.push(now);
    return true;
  };
};

const registerChatHandlers = (_io, socket) => {
  const userId = socket.userId;
  const allowSend = createRateLimiter(30, 10 * 1000);

  const fail = (message) => socket.emit("messageError", { message });

  const buildTypeFields = (data) => {
    const type = data.type || "text";
    if (!CLIENT_MESSAGE_TYPES.includes(type)) return { error: "Invalid message type." };
    if (type === "text") return { type, extraFields: {} };

    if (type === "gif") {
      if (!isSafeMediaUrl(data.fileUrl)) return { error: "Invalid GIF URL." };
      return {
        type,
        extraFields: {
          fileUrl: data.fileUrl,
          fileName: typeof data.fileName === "string" ? data.fileName.slice(0, 120) : "GIF",
        },
      };
    }

    if (type === "sticker") {
      return { type, extraFields: {} };
    }

    if (type === "location") {
      const lat = Number(data.location?.lat);
      const lng = Number(data.location?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return { error: "Invalid location coordinates." };
      }
      return {
        type,
        extraFields: {
          location: {
            lat,
            lng,
            label: typeof data.location?.label === "string" ? data.location.label.slice(0, 200) : "",
          },
        },
      };
    }

    if (type === "contact") {
      const c = data.sharedContact || {};
      if (!c.username && !c.userId) return { error: "Invalid contact card." };
      return {
        type,
        extraFields: {
          sharedContact: {
            userId: isValidObjectId(c.userId) ? c.userId : undefined,
            username: typeof c.username === "string" ? c.username.slice(0, 80) : "",
            firstName: typeof c.firstName === "string" ? c.firstName.slice(0, 80) : "",
            lastName: typeof c.lastName === "string" ? c.lastName.slice(0, 80) : "",
            avatar: typeof c.avatar === "string" ? c.avatar.slice(0, 300) : "",
            phone: typeof c.phone === "string" ? c.phone.slice(0, 40) : "",
            email: typeof c.email === "string" ? c.email.slice(0, 120) : "",
          },
        },
      };
    }

    if (!isSafeUploadUrl(data.fileUrl)) return { error: "Invalid file." };
    return {
      type,
      extraFields: {
        fileUrl: data.fileUrl,
        fileName: typeof data.fileName === "string" ? data.fileName.slice(0, 255) : undefined,
        fileSize: Number.isFinite(data.fileSize) ? data.fileSize : undefined,
        mimeType: typeof data.mimeType === "string" ? data.mimeType.slice(0, 100) : undefined,
        ...(typeof data.transcript === "string" && data.transcript.trim()
          ? { transcript: data.transcript.trim().slice(0, 5000) }
          : {}),
      },
    };
  };

  socket.on("joinConversation", async (conversationId) => {
    try {
      if (!isValidObjectId(conversationId)) return;
      const allowed = await Conversation.exists({
        _id: conversationId,
        members: userId,
      });
      if (allowed) socket.join(String(conversationId));
    } catch (err) {
      console.error("joinConversation error:", err.message);
    }
  });

  socket.on("leaveConversation", (conversationId) => {
    if (typeof conversationId === "string") socket.leave(conversationId);
  });

  // With an ack the sender learns the outcome, so a failed message can be retried.
  socket.on("sendMessage", async (data = {}, ack) => {
    const reject = (message) =>
      typeof ack === "function" ? ack({ ok: false, error: message }) : fail(message);
    try {
      if (!allowSend()) return reject("You are sending messages too fast.");

      const { type, extraFields, error } = buildTypeFields(data);
      if (error) return reject(error);

      const content = typeof data.content === "string" ? data.content : "";
      if ((type === "text" || type === "sticker") && !content.trim()) {
        return reject("Missing required message data.");
      }
      if (content.length > MAX_CONTENT_LENGTH) return reject("Message is too long.");

      const sent = await createAndBroadcastMessage({
        senderId: userId,
        conversationId: data.conversationId,
        fields: {
          content,
          type,
          replyTo: data.replyTo,
          threadRoot: data.threadRoot,
          ...extraFields,
        },
      });
      if (typeof ack === "function") ack({ ok: true, messageId: String(sent._id) });
    } catch (err) {
      reject(err.statusCode ? err.message : "Failed to send message");
    }
  });

  socket.on("forwardMessage", async (data = {}) => {
    try {
      if (!allowSend()) return fail("You are sending messages too fast.");

      const { type, extraFields, error } = buildTypeFields(data);
      if (error) return fail(error);

      const content =
        typeof data.originalMessageContent === "string"
          ? data.originalMessageContent
          : "";
      if (content.length > MAX_CONTENT_LENGTH) return fail("Message is too long.");
      if (type === "text" && !content.trim()) return fail("Nothing to forward.");

      await createAndBroadcastMessage({
        senderId: userId,
        conversationId: data.newConversationId,
        fields: {
          content,
          type,
          isForwarded: true,
          originalSender: isValidObjectId(data.originalSenderId)
            ? data.originalSenderId
            : undefined,
          ...extraFields,
        },
      });
    } catch (err) {
      fail(err.statusCode ? err.message : "Failed to forward message");
    }
  });

  // Typing indicators go to the conversation room; a socket can only be in
  // rooms of conversations it belongs to (joined on connect / joinConversation).
  const relayTyping = (conversationId, isTyping) => {
    if (typeof conversationId !== "string" || !socket.rooms.has(conversationId)) {
      return;
    }
    socket.to(conversationId).emit("typing", { conversationId, userId, isTyping });
  };

  socket.on("typing", ({ conversationId, isTyping } = {}) =>
    relayTyping(conversationId, Boolean(isTyping)),
  );
  socket.on("stopTyping", ({ conversationId } = {}) =>
    relayTyping(conversationId, false),
  );
};

module.exports = { registerChatHandlers };
