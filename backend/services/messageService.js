const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const { emitToUsers } = require("../socketSetup");
const { notifyMany } = require("./notificationService");
const { fetchLinkPreview } = require("./linkPreviewService");
const {
  SENDER_FIELDS,
  idOf,
  isGroupAdmin,
  getUserSettings,
  loadConversationForUser,
} = require("../utils/conversationService");
const { isValidObjectId } = require("../utils/validation");

const URL_REGEX = /https?:\/\/[^\s<]+/i;
const MENTION_REGEX = /@([a-zA-Z0-9_.-]{2,40})/g;

const populateMessageQuery = (query) =>
  query
    .populate("sender", SENDER_FIELDS)
    .populate("originalSender", SENDER_FIELDS)
    .populate("reactions.user", "username avatar")
    .populate("mentions", "username firstName lastName avatar")
    .populate("readBy", SENDER_FIELDS)
    .populate("readReceipts.user", SENDER_FIELDS)
    .populate({
      path: "replyTo",
      select: "sender content type fileUrl fileName timestamp",
      populate: { path: "sender", select: SENDER_FIELDS },
    })
    .populate("conversation", "members name isGroupChat");

const isBlockedBetween = async (conversation, senderId) => {
  if (conversation.isGroupChat) return false;
  const otherId = conversation.members.map(idOf).find((id) => id !== String(senderId));
  if (!otherId) return false;
  const users = await User.find({ _id: { $in: [senderId, otherId] } }).select(
    "blockedUsers",
  );
  return users.some((u) => {
    const target = idOf(u) === String(senderId) ? otherId : String(senderId);
    return u.blockedUsers.some((b) => idOf(b) === target);
  });
};

const resolveMentions = async (conversation, content) => {
  if (!conversation.isGroupChat || typeof content !== "string" || !content.includes("@")) {
    return [];
  }
  const matches = [...content.matchAll(MENTION_REGEX)].map((m) => m[1]);
  if (!matches.length) return [];
  const members = await User.find({
    _id: { $in: conversation.members },
    username: { $in: matches },
  }).select("_id username");
  return members.map((u) => u._id);
};

const snippetForMessage = (populated) => {
  const media = {
    image: "📷 Photo",
    video: "🎬 Video",
    audio: /^voice-message/.test(populated.fileName || "") ? "🎤 Voice message" : "🎵 Audio",
    file: `📎 ${populated.fileName || "File"}`,
    gif: "🎞️ GIF",
    sticker: "✨ Sticker",
    poll: `📊 Poll: ${populated.poll?.question || ""}`,
    location: `📍 ${populated.location?.label || "Shared location"}`,
    contact: `👤 Contact: ${populated.sharedContact?.username || "User"}`,
  };
  let snippet = media[populated.type] || populated.content || "Sent a message";
  if (snippet.length > 60) snippet = `${snippet.substring(0, 57)}...`;
  return snippet;
};

/**
 * Shared pipeline for creating, populating, broadcasting, and notifying a message.
 * Used by socket `sendMessage`, `forwardMessage`, polls, and scheduled message dispatch.
 */
const createAndBroadcastMessage = async ({ senderId, conversationId, fields }) => {
  if (!isValidObjectId(conversationId)) {
    throw Object.assign(new Error("Invalid conversation."), { statusCode: 400 });
  }

  const conversation = await Conversation.findById(conversationId);
  if (!conversation || !conversation.members.some((m) => idOf(m) === String(senderId))) {
    throw Object.assign(new Error("You are not a member of this conversation."), {
      statusCode: 403,
    });
  }
  if (conversation.isGroupChat && conversation.onlyAdminsCanPost && !isGroupAdmin(conversation, senderId)) {
    throw Object.assign(new Error("Only group admins can send messages in this group."), {
      statusCode: 403,
    });
  }
  if (await isBlockedBetween(conversation, senderId)) {
    throw Object.assign(new Error("You cannot message this user."), { statusCode: 403 });
  }

  let replyToId = null;
  if (fields.replyTo && isValidObjectId(fields.replyTo)) {
    const parent = await Message.findOne({
      _id: fields.replyTo,
      conversation: conversation._id,
    }).select("_id");
    if (parent) replyToId = parent._id;
  }

  const mentions = await resolveMentions(conversation, fields.content);

  let linkPreview = null;
  if ((fields.type || "text") === "text" && typeof fields.content === "string") {
    const urlMatch = fields.content.match(URL_REGEX);
    if (urlMatch) {
      linkPreview = await fetchLinkPreview(urlMatch[0]).catch(() => null);
    }
  }

  const expiresAt =
    conversation.disappearingDuration > 0
      ? new Date(Date.now() + conversation.disappearingDuration * 1000)
      : null;

  const message = await Message.create({
    sender: senderId,
    conversation: conversation._id,
    readBy: [senderId],
    readReceipts: [{ user: senderId, readAt: new Date() }],
    ...fields,
    replyTo: replyToId,
    mentions,
    linkPreview: linkPreview || undefined,
    expiresAt,
  });

  const unhiddenMemberIds = (conversation.userSettings || [])
    .filter((s) => s.isHidden)
    .map((s) => idOf(s.user));

  await Conversation.updateOne(
    { _id: conversation._id },
    {
      $set: {
        lastMessage: message._id,
        "userSettings.$[].isHidden": false,
      },
    },
  );

  const populated = await populateMessageQuery(Message.findById(message._id));
  emitToUsers(conversation.members, "newMessage", populated);

  if (unhiddenMemberIds.length > 0) {
    await Promise.all(
      unhiddenMemberIds.map(async (memberId) => {
        const reopened = await loadConversationForUser(conversation._id, memberId);
        if (reopened) emitToUsers([memberId], "conversationAdded", reopened);
      }),
    );
  }

  const snippet = snippetForMessage(populated);
  const mentionSet = new Set(mentions.map(idOf));

  await notifyMany(
    conversation.members
      .filter((m) => idOf(m) !== String(senderId))
      .map((m) => {
        const memberId = idOf(m);
        const settings = getUserSettings(conversation, memberId);
        const isMentioned = mentionSet.has(memberId);
        // Muted chats suppress regular message alerts, unless directly @mentioned.
        if (settings.isMuted && !isMentioned) return null;
        return {
          recipient: m,
          type: isMentioned ? "mention" : "newMessage",
          content: isMentioned
            ? `${populated.sender.username} mentioned you in ${conversation.name || "a group"}: ${snippet}`
            : `${populated.sender.username}: ${snippet}`,
          relatedEntity: conversation._id,
          relatedUser: senderId,
        };
      })
      .filter(Boolean),
  );

  return populated;
};

module.exports = {
  populateMessageQuery,
  createAndBroadcastMessage,
  isBlockedBetween,
  resolveMentions,
};
