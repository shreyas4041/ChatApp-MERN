const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { emitToUsers } = require("../socketSetup");
const { applyPrivacy } = require("./privacy");

const MEMBER_FIELDS =
  "username avatar email firstName lastName gender online lastSeen status privacy friends";
const SENDER_FIELDS = "username avatar email firstName lastName";

const DEFAULT_SETTINGS = {
  isPinned: false,
  isArchived: false,
  isMuted: false,
  mutedUntil: null,
  notificationLevel: "",
  keywordAlerts: [],
  draft: "",
  draftReplyTo: null,
  isHidden: false,
  clearedBefore: null,
  category: "personal",
  wallpaper: "",
  notifyLevel: "",
  markedUnreadFrom: null,
};

const idOf = (value) => String(value?._id || value);

const isGroupAdmin = (conversation, userId) => {
  if (!conversation || !conversation.isGroupChat) return false;
  const uid = idOf(userId);
  if (conversation.admin && idOf(conversation.admin) === uid) return true;
  return (conversation.admins || []).some((a) => idOf(a) === uid);
};

// Channels stay quiet unless you are mentioned; other chats notify every message.
const effectiveNotifyLevel = (conversation, settings) => {
  if (settings.notificationLevel === "muted") return "off";
  if (settings.notificationLevel === "mentions" || settings.notificationLevel === "all") {
    return settings.notificationLevel;
  }
  return settings.notifyLevel || (conversation.isChannel ? "mentions" : "all");
};

const isMutedNow = (settings) => {
  if (!settings?.isMuted) return false;
  if (!settings.mutedUntil) return true;
  return new Date(settings.mutedUntil).getTime() > Date.now();
};

const getUserSettings = (conversation, userId) => {
  const entry = (conversation.userSettings || []).find(
    (s) => idOf(s.user) === idOf(userId),
  );
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(entry ? entry.toObject?.() || entry : {}),
  };
  merged.isMuted = isMutedNow(merged);
  if (!merged.isMuted) merged.mutedUntil = null;
  return merged;
};

// Upserts one user's preference on a conversation document (not saved here).
const setUserSetting = (conversation, userId, patch) => {
  let entry = conversation.userSettings.find(
    (s) => idOf(s.user) === idOf(userId),
  );
  if (!entry) {
    conversation.userSettings.push({ user: userId });
    entry = conversation.userSettings[conversation.userSettings.length - 1];
  }
  Object.assign(entry, patch);
  return entry;
};

// Plain object shaped for one viewer: personal flags flattened onto the root,
// and member presence filtered by each member's privacy rules.
const serializeForUser = (conversation, userId, extra = {}) => {
  const plain = conversation.toObject ? conversation.toObject() : { ...conversation };
  const settings = getUserSettings(conversation, userId);
  const {
    isPinned,
    isArchived,
    isMuted,
    mutedUntil,
    notificationLevel,
    keywordAlerts,
    draft,
    draftReplyTo,
    category,
    wallpaper,
  } = settings;
  delete plain.userSettings;

  if (Array.isArray(plain.members)) {
    plain.members = plain.members.map((m) =>
      typeof m === "object" && m?._id ? applyPrivacy(m, userId) : m,
    );
  }

  const adminIds = new Set((plain.admins || []).map(idOf));
  if (plain.admin) adminIds.add(idOf(plain.admin));
  plain.adminIds = [...adminIds];
  const guestMemberIds = (plain.guestMembers || []).map(idOf);
  plain.guestMemberIds = guestMemberIds;
  plain.isGuest = guestMemberIds.includes(idOf(userId));

  return {
    ...plain,
    isPinned,
    // An archived channel is archived for everyone.
    isArchived: isArchived || Boolean(plain.archivedAt),
    isMuted,
    mutedUntil,
    draft: draft || "",
    draftReplyTo: draftReplyTo || null,
    category,
    wallpaper: wallpaper || "",
    notifyLevel: effectiveNotifyLevel(conversation, settings),
    notificationLevel:
      notificationLevel || (isMuted ? "muted" : conversation.isChannel ? "mentions" : "all"),
    keywordAlerts: Array.isArray(keywordAlerts) ? keywordAlerts : [],
    markedUnreadFrom: settings.markedUnreadFrom || null,
    ...extra,
  };
};

const populateConversation = (query) =>
  query
    .populate("members", MEMBER_FIELDS)
    .populate("admin", SENDER_FIELDS)
    .populate("admins", SENDER_FIELDS)
    .populate({
      path: "lastMessage",
      populate: { path: "sender", select: SENDER_FIELDS },
    })
    .populate({
      path: "pinnedMessages.message",
      populate: { path: "sender", select: SENDER_FIELDS },
    })
    .populate("pinnedMessages.pinnedBy", SENDER_FIELDS)
    .populate("tasks.createdBy", SENDER_FIELDS)
    .populate("tasks.assignee", SENDER_FIELDS)
    .populate({
      path: "userSettings.draftReplyTo",
      select: "content type fileName sender",
      populate: { path: "sender", select: SENDER_FIELDS },
    });

const countUnread = (
  conversationId,
  userId,
  unreadClearedAt = null,
  clearedBefore = null,
  markedUnreadFrom = null,
) => {
  const query = {
    conversation: conversationId,
    threadRoot: null,
    deletedFor: { $ne: userId },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  };
  if (markedUnreadFrom) {
    // "Mark unread" counts from that message on, without touching read receipts.
    query.sender = { $ne: userId };
    query.timestamp = { $gte: new Date(markedUnreadFrom) };
    return Message.countDocuments(query);
  }
  query.readBy = { $ne: userId };
  const cutoff = [unreadClearedAt, clearedBefore]
    .filter(Boolean)
    .map((d) => new Date(d))
    .sort((a, b) => b - a)[0];
  if (cutoff) query.timestamp = { $gt: cutoff };
  return Message.countDocuments(query);
};

// Loads a conversation fully populated and serialized for `userId`.
const loadConversationForUser = async (conversationId, userId) => {
  const conversation = await populateConversation(
    Conversation.findById(conversationId),
  );
  if (!conversation) return null;
  const { unreadClearedAt, clearedBefore, markedUnreadFrom } = getUserSettings(conversation, userId);
  const unreadCount = await countUnread(
    conversation._id,
    userId,
    unreadClearedAt,
    clearedBefore,
    markedUnreadFrom,
  );
  const serialized = serializeForUser(conversation, userId, { unreadCount });
  if (
    clearedBefore &&
    serialized.lastMessage &&
    new Date(serialized.lastMessage.timestamp || serialized.lastMessage.createdAt) <= new Date(clearedBefore)
  ) {
    serialized.lastMessage = null;
  }
  return serialized;
};

// Sends each member their own serialization of the conversation.
const emitConversationToMembers = async (conversationId, event) => {
  const conversation = await populateConversation(
    Conversation.findById(conversationId),
  );
  if (!conversation) return null;
  conversation.members.forEach((member) => {
    emitToUsers([member._id], event, serializeForUser(conversation, member._id));
  });
  return conversation;
};

const isMember = (conversation, userId) =>
  (conversation.members || []).some((m) => idOf(m) === idOf(userId));

module.exports = {
  MEMBER_FIELDS,
  SENDER_FIELDS,
  idOf,
  isGroupAdmin,
  isMutedNow,
  effectiveNotifyLevel,
  getUserSettings,
  setUserSetting,
  serializeForUser,
  populateConversation,
  countUnread,
  loadConversationForUser,
  emitConversationToMembers,
  isMember,
};
