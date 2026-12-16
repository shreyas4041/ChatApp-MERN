const crypto = require("crypto");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const Webhook = require("../models/Webhook");
const { emitToUsers } = require("../socketSetup");
const { notifyMany } = require("./notificationService");
const { fetchLinkPreview } = require("./linkPreviewService");
const {
  SENDER_FIELDS,
  idOf,
  isGroupAdmin,
  getUserSettings,
  effectiveNotifyLevel,
  loadConversationForUser,
} = require("../utils/conversationService");
const { isValidObjectId } = require("../utils/validation");
const Workspace = require("../models/Workspace");
const presence = require("../socket/presence");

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
    .populate("conversation", "members name isGroupChat isChannel");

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

// @username, @channel / @everyone, @here (online members) and @user-group.
const resolveMentions = async (conversation, content) => {
  if (!conversation.isGroupChat || typeof content !== "string" || !content.includes("@")) {
    return [];
  }
  const raw = [...content.matchAll(MENTION_REGEX)].map((m) => m[1]);
  if (!raw.length) return [];
  // "hi @sam." should still find sam.
  const names = [...new Set(raw.flatMap((n) => [n, n.replace(/[.-]+$/, "")]))];
  const lower = names.map((n) => n.toLowerCase());
  const memberIds = conversation.members.map(idOf);
  const found = new Set();

  if (lower.includes("channel") || lower.includes("everyone")) {
    memberIds.forEach((id) => found.add(id));
  }
  if (lower.includes("here")) {
    memberIds.filter((id) => presence.isOnline(id)).forEach((id) => found.add(id));
  }
  if (conversation.workspace) {
    const workspace = await Workspace.findById(conversation.workspace).select("userGroups").lean();
    (workspace?.userGroups || [])
      .filter((g) => lower.includes(g.handle))
      .forEach((g) =>
        g.members.map(idOf).filter((id) => memberIds.includes(id)).forEach((id) => found.add(id)),
      );
  }

  const users = await User.find({
    _id: { $in: conversation.members },
    username: { $in: names },
  }).select("_id");
  users.forEach((u) => found.add(idOf(u)));

  return [...found];
};

const snippetForMessage = (populated) => {
  const media = {
    image: "Photo",
    video: "Video",
    audio: /^voice-message/.test(populated.fileName || "") ? "Voice message" : "Audio",
    file: populated.fileName || "File",
    gif: "GIF",
    sticker: "Sticker",
    poll: `Poll: ${populated.poll?.question || ""}`,
    location: populated.location?.label || "Shared location",
    contact: `Contact: ${populated.sharedContact?.username || "User"}`,
  };
  let snippet = media[populated.type] || populated.content || "Sent a message";
  if (snippet.length > 60) snippet = `${snippet.substring(0, 57)}...`;
  return snippet;
};

// Keeps a thread's reply counter right after replies are removed.
const refreshThread = async (rootId) => {
  const [replyCount, last] = await Promise.all([
    Message.countDocuments({ threadRoot: rootId }),
    Message.findOne({ threadRoot: rootId }).sort({ timestamp: -1 }).select("timestamp"),
  ]);
  await Message.updateOne(
    { _id: rootId },
    { $set: { replyCount, lastReplyAt: last?.timestamp || null } },
  );
  return { replyCount, lastReplyAt: last?.timestamp || null };
};

const matchesKeywordAlert = (keywords, text) => {
  if (!Array.isArray(keywords) || !keywords.length || !text) return null;
  const lower = String(text).toLowerCase();
  return keywords.find((kw) => kw && lower.includes(String(kw).trim().toLowerCase())) || null;
};

// Fire-and-forget signed HTTP POST to any active outgoing webhooks on the channel.
const dispatchOutgoingWebhooks = async (conversation, populated) => {
  if (!conversation?.isChannel || populated?.botName) return;
  try {
    const hooks = await Webhook.find({
      conversation: conversation._id,
      direction: "outgoing",
      isActive: true,
    }).select("+secret");
    if (!hooks.length) return;

    const payload = JSON.stringify({
      event: "message.created",
      conversationId: String(conversation._id),
      channelName: conversation.name || "",
      message: {
        _id: String(populated._id),
        content: populated.content || "",
        type: populated.type || "text",
        sender: populated.sender
          ? { _id: String(populated.sender._id), username: populated.sender.username }
          : null,
        timestamp: populated.timestamp,
      },
    });

    await Promise.allSettled(
      hooks.map(async (hook) => {
        if (!hook.targetUrl) return;
        if (Array.isArray(hook.events) && hook.events.length && !hook.events.includes("message.created")) {
          return;
        }
        const sig = crypto
          .createHmac("sha256", hook.secret || "")
          .update(payload)
          .digest("hex");
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
          await fetch(hook.targetUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Vynora-Event": "message.created",
              "X-Vynora-Signature": `sha256=${sig}`,
            },
            body: payload,
            signal: controller.signal,
          });
          await Webhook.updateOne({ _id: hook._id }, { $set: { lastTriggeredAt: new Date() } });
        } finally {
          clearTimeout(timer);
        }
      }),
    );
  } catch {
    // Outgoing webhook delivery never blocks message delivery.
  }
};

// Who hears about a new message, and as what.
const buildNotifications = ({
  conversation,
  senderId,
  senderName,
  mentions,
  followers,
  snippet,
  rawContent,
}) => {
  const mentioned = new Set(mentions.map(idOf));
  const following = followers && new Set(followers.map(idOf));
  const where = conversation.isChannel
    ? `#${conversation.name}`
    : conversation.name || "a group";

  return conversation.members
    .filter((m) => idOf(m) !== String(senderId))
    .map((member) => {
      const memberId = idOf(member);
      const settings = getUserSettings(conversation, memberId);
      const level = effectiveNotifyLevel(conversation, settings);
      const isMentioned = mentioned.has(memberId);
      const matchedKeyword = matchesKeywordAlert(settings.keywordAlerts, rawContent || snippet);
      if (level === "off") return null;
      // Muted chats and "mentions only" suppress everything but mentions and keyword alerts.
      if (!isMentioned && !matchedKeyword) {
        if (settings.isMuted) return null;
        if (following ? !following.has(memberId) : level !== "all") return null;
      }
      let type = "newMessage";
      let content = `${senderName}: ${snippet}`;
      if (following) {
        type = "threadReply";
        content = `${senderName} replied in a thread in ${where}: ${snippet}`;
      }
      if (matchedKeyword) {
        type = "mention";
        content = `${senderName} matched keyword "${matchedKeyword}" in ${where}: ${snippet}`;
      }
      if (isMentioned) {
        type = "mention";
        content = `${senderName} mentioned you in ${where}: ${snippet}`;
      }
      return {
        recipient: member,
        type,
        content,
        relatedEntity: conversation._id,
        relatedUser: senderId,
      };
    })
    .filter(Boolean);
};

const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });

/**
 * Shared pipeline for creating, populating, broadcasting, and notifying a message.
 * Used by socket `sendMessage`, `forwardMessage`, polls, webhooks and scheduled
 * message dispatch. `fields.threadRoot` makes the message a thread reply.
 */
const createAndBroadcastMessage = async ({ senderId, conversationId, fields }) => {
  if (!isValidObjectId(conversationId)) throw fail("Invalid conversation.", 400);

  const conversation = await Conversation.findById(conversationId);
  if (!conversation || !conversation.members.some((m) => idOf(m) === String(senderId))) {
    throw fail("You are not a member of this conversation.", 403);
  }
  if (conversation.archivedAt) throw fail("This channel is archived.", 403);
  if (
    conversation.isGroupChat &&
    conversation.onlyAdminsCanPost &&
    !isGroupAdmin(conversation, senderId) &&
    !(conversation.isChannel && fields.threadRoot)
  ) {
    throw fail(
      conversation.isChannel
        ? "Only channel admins can post in this channel."
        : "Only group admins can send messages in this group.",
      403,
    );
  }
  if (await isBlockedBetween(conversation, senderId)) {
    throw fail("You cannot message this user.", 403);
  }

  let root = null;
  if (fields.threadRoot) {
    if (isValidObjectId(fields.threadRoot)) {
      root = await Message.findOne({
        _id: fields.threadRoot,
        conversation: conversation._id,
        threadRoot: null,
      }).select("_id sender threadParticipants");
    }
    if (!root) throw fail("The message you are replying to no longer exists.", 404);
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
    threadRoot: root?._id || null,
    replyTo: replyToId,
    mentions,
    linkPreview: linkPreview || undefined,
    expiresAt,
  });

  const populated = await populateMessageQuery(Message.findById(message._id));
  const snippet = snippetForMessage(populated);
  const senderName = fields.botName || populated.sender.username;

  if (root) {
    const updatedRoot = await Message.findByIdAndUpdate(
      root._id,
      {
        $inc: { replyCount: 1 },
        $set: { lastReplyAt: message.timestamp },
        $addToSet: { threadParticipants: { $each: [root.sender, senderId, ...mentions] } },
      },
      { new: true },
    ).select("replyCount lastReplyAt threadParticipants");

    emitToUsers(conversation.members, "threadReply", {
      conversationId: conversation._id,
      rootId: root._id,
      reply: populated,
      replyCount: updatedRoot.replyCount,
      lastReplyAt: updatedRoot.lastReplyAt,
      threadParticipants: updatedRoot.threadParticipants,
    });

    await notifyMany(
      buildNotifications({
        conversation,
        senderId,
        senderName,
        mentions,
        followers: updatedRoot.threadParticipants,
        snippet,
      }),
    );
    return populated;
  }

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

  emitToUsers(conversation.members, "newMessage", populated);

  if (unhiddenMemberIds.length > 0) {
    await Promise.all(
      unhiddenMemberIds.map(async (memberId) => {
        const reopened = await loadConversationForUser(conversation._id, memberId);
        if (reopened) emitToUsers([memberId], "conversationAdded", reopened);
      }),
    );
  }

  await notifyMany(
    buildNotifications({
      conversation,
      senderId,
      senderName,
      mentions,
      snippet,
      rawContent: populated.content,
    }),
  );

  void dispatchOutgoingWebhooks(conversation, populated);

  return populated;
};

module.exports = {
  populateMessageQuery,
  createAndBroadcastMessage,
  isBlockedBetween,
  resolveMentions,
  refreshThread,
};
