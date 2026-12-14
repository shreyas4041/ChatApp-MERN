const crypto = require("crypto");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const Message = require("../models/Message");
const { notifyMany } = require("../services/notificationService");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const { populateMessageQuery } = require("../services/messageService");
const {
  emitToUsers,
  joinUsersToConversationRoom,
  removeUsersFromConversationRoom,
} = require("../socketSetup");
const {
  MEMBER_FIELDS,
  SENDER_FIELDS,
  idOf,
  isMember,
  isGroupAdmin,
  getUserSettings,
  setUserSetting,
  serializeForUser,
  populateConversation,
  loadConversationForUser,
  emitConversationToMembers,
  countUnread,
} = require("../utils/conversationService");
const Webhook = require("../models/Webhook");
const { loadWorkspaceRole } = require("../services/workspaceService");
const { normalizeChannelName } = require("../utils/channels");
const { PAGE_SIZE, searchConditions } = require("../utils/messageSearch");
const { MAX_TASK_TEXT, parseTaskDetails, notifyAssignee, compareTasks } = require("../services/taskService");
const { isValidObjectId, isNonEmptyString } = require("../utils/validation");

// Loads a conversation and makes sure the requester belongs to it.
// Sends the error response itself and returns null when access is denied.
const getMemberConversation = async (req, res, conversationId) => {
  if (!isValidObjectId(conversationId)) {
    res.status(400).json({ message: "Invalid conversation ID" });
    return null;
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    res.status(404).json({ message: "Conversation not found" });
    return null;
  }
  if (!isMember(conversation, req.user._id)) {
    res.status(403).json({ message: "Not a member of this conversation" });
    return null;
  }
  return conversation;
};

const getAdminGroup = async (req, res, conversationId) => {
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return null;
  if (!conversation.isGroupChat) {
    res.status(400).json({ message: "This is not a group chat." });
    return null;
  }
  if (!isGroupAdmin(conversation, req.user._id)) {
    res.status(403).json({ message: "Only a group admin can do this." });
    return null;
  }
  return conversation;
};

const collectFileUrls = async (conversationId) => {
  const messages = await Message.find({
    conversation: conversationId,
    fileUrl: { $exists: true, $ne: null },
  }).select("fileUrl");
  return messages.map((m) => m.fileUrl);
};

exports.accessOrCreateConversation = async (req, res) => {
  const { userId } = req.body || {};
  if (!isValidObjectId(userId)) {
    return res.status(400).json({ message: "A valid userId is required" });
  }
  if (userId === req.user._id.toString()) {
    return res
      .status(400)
      .json({ message: "You cannot start a conversation with yourself" });
  }

  const [currentUser, otherUser] = await Promise.all([
    User.findById(req.user._id).select("blockedUsers"),
    User.findById(userId).select("blockedUsers"),
  ]);

  if (!otherUser) {
    return res.status(404).json({ message: "User not found" });
  }
  if (currentUser.blockedUsers.includes(userId)) {
    return res.status(403).json({ message: "You have blocked this user" });
  }
  if (otherUser.blockedUsers.includes(req.user._id)) {
    return res.status(403).json({ message: "This user has blocked you" });
  }

  let conversation = await Conversation.findOne({
    isGroupChat: false,
    members: { $all: [req.user._id, userId], $size: 2 },
  });
  let created = false;

  if (!conversation) {
    conversation = await Conversation.create({
      isGroupChat: false,
      members: [req.user._id, userId],
    });
    created = true;
    joinUsersToConversationRoom([req.user._id, userId], conversation._id);
    emitToUsers(
      [userId],
      "conversationAdded",
      await loadConversationForUser(conversation._id, userId),
    );
  } else {
    const settings = getUserSettings(conversation, req.user._id);
    if (settings.isHidden) {
      setUserSetting(conversation, req.user._id, { isHidden: false });
      await conversation.save({ timestamps: false });
    }
  }

  const full = await loadConversationForUser(conversation._id, req.user._id);
  res.status(created ? 201 : 200).json(full);
};

// POST /api/conversations/saved : opens your own "Saved Messages" chat.
exports.openSavedMessages = async (req, res) => {
  const query = { isSaved: true, members: req.user._id };
  let conversation = await Conversation.findOne(query);
  let created = false;
  if (!conversation) {
    try {
      conversation = await Conversation.create({ isSaved: true, isGroupChat: false, members: [req.user._id] });
      created = true;
    } catch (err) {
      // Two clicks at once: the unique index let only one through.
      if (err.code !== 11000) throw err;
      conversation = await Conversation.findOne(query);
    }
  }
  if (created) joinUsersToConversationRoom([req.user._id], conversation._id);
  else if (getUserSettings(conversation, req.user._id).isHidden) {
    setUserSetting(conversation, req.user._id, { isHidden: false });
    await conversation.save({ timestamps: false });
  }
  res.status(created ? 201 : 200).json(await loadConversationForUser(conversation._id, req.user._id));
};

// Fetch all conversations for a user.
// By default only non-archived conversations are returned; pass
// ?archived=true for the archive view.
exports.fetchConversations = async (req, res) => {
  const { category, archived } = req.query;
  const userId = req.user._id;
  const wantArchived = archived === "true";

  const conversations = await populateConversation(
    Conversation.find({ members: userId }),
  );

  // Per-user unread calculation respects disappearing expiry, clearedBefore, and unreadClearedAt.
  const unreadPairs = await Promise.all(
    conversations.map(async (conv) => {
      const { unreadClearedAt, clearedBefore, markedUnreadFrom } = getUserSettings(conv, userId);
      const count = await countUnread(
        conv._id,
        userId,
        unreadClearedAt,
        clearedBefore,
        markedUnreadFrom,
      );
      return [conv._id.toString(), count];
    }),
  );
  const unreadMap = new Map(unreadPairs);

  const result = conversations
    .filter((conv) => {
      const settings = getUserSettings(conv, userId);
      if (settings.isHidden) return false;
      if ((settings.isArchived || Boolean(conv.archivedAt)) !== wantArchived) return false;
      if (category && category !== "all" && settings.category !== category) {
        return false;
      }
      return true;
    })
    .map((conv) => {
      const settings = getUserSettings(conv, userId);
      const item = serializeForUser(conv, userId, {
        unreadCount: unreadMap.get(conv._id.toString()) || 0,
      });
      if (
        settings.clearedBefore &&
        item.lastMessage &&
        new Date(item.lastMessage.timestamp || item.lastMessage.createdAt) <= new Date(settings.clearedBefore)
      ) {
        item.lastMessage = null;
      }
      return item;
    })
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });

  res.status(200).json(result);
};

// Create Group Chat
exports.createGroupChat = async (req, res) => {
  const { name, members: rawMembers, groupAvatar } = req.body || {};

  if (!isNonEmptyString(name) || !Array.isArray(rawMembers)) {
    return res
      .status(400)
      .json({ message: "Please fill all the fields (name, members)" });
  }
  if (name.trim().length > 50) {
    return res
      .status(400)
      .json({ message: "Group name cannot exceed 50 characters." });
  }
  if (!rawMembers.every(isValidObjectId)) {
    return res.status(400).json({ message: "Invalid member id in list" });
  }
  if (
    groupAvatar &&
    (typeof groupAvatar !== "string" || !groupAvatar.startsWith("/uploads/"))
  ) {
    return res.status(400).json({ message: "Invalid group avatar" });
  }

  // String ids on both sides so the creator is never added twice.
  const memberIds = [
    ...new Set([...rawMembers.map(String), req.user._id.toString()]),
  ];

  if (memberIds.length < 2) {
    return res.status(400).json({
      message:
        "More than 1 user is required to form a group chat (including yourself)",
    });
  }

  const existingCount = await User.countDocuments({ _id: { $in: memberIds } });
  if (existingCount !== memberIds.length) {
    return res.status(400).json({ message: "One or more users do not exist" });
  }

  const groupChat = await Conversation.create({
    name: name.trim(),
    members: memberIds,
    isGroupChat: true,
    admin: req.user._id,
    admins: [req.user._id],
    groupAvatar: groupAvatar || null,
  });

  joinUsersToConversationRoom(memberIds, groupChat._id);
  await emitConversationToMembers(groupChat._id, "conversationAdded");

  await notifyMany(
    memberIds
      .filter((id) => id !== req.user._id.toString())
      .map((id) => ({
        recipient: id,
        type: "groupMemberAdded",
        content: `You were added to the group "${groupChat.name}" by ${req.user.username}.`,
        relatedEntity: groupChat._id,
        relatedUser: req.user._id,
      })),
  );

  res
    .status(201)
    .json(await loadConversationForUser(groupChat._id, req.user._id));
};

// Get Messages for a specific conversation (supports ?before= and ?around=)
exports.getConversationMessages = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return;

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const now = new Date();
  const { clearedBefore } = getUserSettings(conversation, req.user._id);
  const baseFilter = {
    conversation: conversation._id,
    threadRoot: null,
    deletedFor: { $ne: req.user._id },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    ...(clearedBefore && { timestamp: { $gt: new Date(clearedBefore) } }),
  };

  if (req.query.around && isValidObjectId(req.query.around)) {
    const anchor = await Message.findOne({
      _id: req.query.around,
      ...baseFilter,
    }).select("timestamp");
    if (anchor) {
      const half = Math.floor(limit / 2);
      const [older, newer] = await Promise.all([
        populateMessageQuery(
          Message.find({ ...baseFilter, timestamp: { $lte: anchor.timestamp } })
            .sort({ timestamp: -1 })
            .limit(half + 1),
        ).lean(),
        populateMessageQuery(
          Message.find({ ...baseFilter, timestamp: { $gt: anchor.timestamp } })
            .sort({ timestamp: 1 })
            .limit(half),
        ).lean(),
      ]);
      return res.json([...older.reverse(), ...newer]);
    }
  }

  const query = { ...baseFilter };
  if (req.query.before) {
    const dateBefore = new Date(req.query.before);
    if (isNaN(dateBefore.getTime())) {
      return res
        .status(400)
        .json({ message: "Invalid 'before' timestamp format." });
    }
    query.timestamp = clearedBefore
      ? { $lt: dateBefore, $gt: new Date(clearedBefore) }
      : { $lt: dateBefore };
  }

  const messages = await populateMessageQuery(
    Message.find(query).sort({ timestamp: -1 }).limit(limit),
  ).lean();

  res.json(messages.reverse());
};

// GET /api/conversations/:conversationId/messages/search?q=
exports.searchConversationMessages = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return;

  const conditions = searchConditions(req.query);
  if (!conditions) return res.json([]);

  const { clearedBefore } = getUserSettings(conversation, req.user._id);
  if (clearedBefore) conditions.push({ timestamp: { $gt: new Date(clearedBefore) } });
  const matches = await populateMessageQuery(
    Message.find({
      conversation: conversation._id,
      deletedFor: { $ne: req.user._id },
      $and: conditions,
    })
      .sort({ timestamp: -1 })
      .limit(PAGE_SIZE),
  ).lean();

  res.json(matches);
};

const updateGroupName = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getAdminGroup(req, res, conversationId);
  if (!conversation) return;

  const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const newName = conversation.isChannel ? normalizeChannelName(rawName) : rawName;
  const oldName = conversation.name;

  if (!newName || newName === oldName) {
    return res.status(400).json({ message: "Invalid new name or no change." });
  }
  if (newName.length > 50) {
    return res
      .status(400)
      .json({ message: "Group name cannot exceed 50 characters." });
  }

  conversation.name = newName;
  try {
    await conversation.save();
  } catch (err) {
    if (err.code !== 11000) throw err;
    return res.status(409).json({ message: "A channel with that name already exists." });
  }

  await notifyMany(
    // Channels can be large, so a rename does not ping everyone.
    (conversation.isChannel ? [] : conversation.members)
      .filter((m) => idOf(m) !== idOf(req.user._id))
      .map((m) => ({
        recipient: m,
        type: "groupRenamed",
        content: `Group "${oldName}" was renamed to "${newName}" by ${req.user.username}.`,
        relatedEntity: conversation._id,
        relatedUser: req.user._id,
      })),
  );

  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res
    .status(200)
    .json(await loadConversationForUser(conversation._id, req.user._id));
};
exports.renameGroup = updateGroupName;
exports.updateGroupName = updateGroupName;

// Add User to Group
exports.addToGroup = async (req, res) => {
  const { conversationId } = req.params;
  const { userId: userIdToAdd } = req.body || {};

  if (!isValidObjectId(userIdToAdd)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  const conversation = await getAdminGroup(req, res, conversationId);
  if (!conversation) return;

  if (isMember(conversation, userIdToAdd)) {
    return res.status(400).json({ message: "User is already a member." });
  }
  const userToAdd = await User.findById(userIdToAdd).select(
    "username blockedUsers",
  );
  if (!userToAdd) {
    return res.status(404).json({ message: "User not found" });
  }
  if (userToAdd.blockedUsers.includes(req.user._id)) {
    return res.status(403).json({ message: "This user has blocked you." });
  }

  if (conversation.workspace && !(await loadWorkspaceRole(conversation.workspace, userIdToAdd))) {
    return res.status(400).json({ message: "Add this person to the workspace first." });
  }

  conversation.members.addToSet(userIdToAdd);
  await conversation.save();

  joinUsersToConversationRoom([userIdToAdd], conversation._id);
  const otherMemberIds = conversation.members
    .map(idOf)
    .filter((id) => id !== idOf(req.user._id) && id !== idOf(userIdToAdd));

  await notifyMany([
    {
      recipient: userIdToAdd,
      type: conversation.isChannel ? "channelInvite" : "userAddedToGroup",
      content: conversation.isChannel
        ? `${req.user.username} added you to #${conversation.name}.`
        : `You were added to the group "${conversation.name}" by ${req.user.username}.`,
      relatedEntity: conversation._id,
      relatedUser: req.user._id,
    },
    ...(conversation.isChannel ? [] : otherMemberIds).map((id) => ({
      recipient: id,
      type: "groupMemberAdded",
      content: `${userToAdd.username} was added to "${conversation.name}" by ${req.user.username}.`,
      relatedEntity: conversation._id,
      relatedUser: req.user._id,
    })),
  ]);

  // The new member needs the whole conversation; existing members an update.
  const full = await populateConversation(
    Conversation.findById(conversation._id),
  );
  full.members.forEach((member) => {
    emitToUsers(
      [member._id],
      idOf(member) === idOf(userIdToAdd)
        ? "conversationAdded"
        : "groupDetailsUpdated",
      serializeForUser(full, member._id),
    );
  });

  res
    .status(200)
    .json(await loadConversationForUser(conversation._id, req.user._id));
};

// Remove User from Group (admin removal or leaving)
exports.removeFromGroup = async (req, res) => {
  const { conversationId } = req.params;
  const { userId: userIdToRemove } = req.body || {};

  if (!isValidObjectId(userIdToRemove)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  if (!isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversation ID" });
  }

  const conversation = await Conversation.findById(conversationId).populate(
    "members",
    "_id username",
  );
  if (!conversation) {
    return res.status(404).json({ message: "Conversation not found" });
  }
  if (!conversation.isGroupChat) {
    return res.status(400).json({ message: "This is not a group chat." });
  }

  const removedUser = conversation.members.find(
    (m) => idOf(m) === userIdToRemove,
  );
  if (!removedUser) {
    return res
      .status(400)
      .json({ message: "User is not a member of this group." });
  }

  const isAdmin = isGroupAdmin(conversation, req.user._id);
  const isRemovingSelf = userIdToRemove === idOf(req.user._id);
  if (!isAdmin && !isRemovingSelf) {
    return res
      .status(403)
      .json({ message: "Not authorized to remove this member." });
  }

  const remainingIds = conversation.members
    .map(idOf)
    .filter((id) => id !== userIdToRemove);

  removeUsersFromConversationRoom([userIdToRemove], conversation._id);
  emitToUsers([userIdToRemove], "conversationDeleted", {
    conversationId: conversation._id,
  });

  // Last member left: the group is gone. Public channels stay, so others can join.
  const keepEmpty = conversation.isChannel && conversation.visibility === "public";
  if (remainingIds.length === 0 && !keepEmpty) {
    const files = await collectFileUrls(conversation._id);
    await Message.deleteMany({ conversation: conversation._id });
    await Conversation.findByIdAndDelete(conversation._id);
    await Webhook.deleteMany({ conversation: conversation._id });
    scheduleFileCleanup([...files, conversation.groupAvatar]);
    return res.status(200).json({ _id: conversation._id, deleted: true });
  }

  const remainingAdmins = (conversation.admins || [])
    .map(idOf)
    .filter((id) => id !== userIdToRemove && remainingIds.includes(id));
  const nextPrimaryAdmin =
    idOf(conversation.admin) === userIdToRemove
      ? remainingAdmins[0] || remainingIds[0]
      : conversation.admin;
  if (nextPrimaryAdmin && !remainingAdmins.includes(idOf(nextPrimaryAdmin))) {
    remainingAdmins.push(idOf(nextPrimaryAdmin));
  }

  await Conversation.updateOne(
    { _id: conversation._id },
    {
      $pull: { members: userIdToRemove, guestMembers: userIdToRemove },
      $set: { admin: nextPrimaryAdmin || null, admins: remainingAdmins },
    },
  );

  const content = isRemovingSelf
    ? `${removedUser.username} left the group "${conversation.name}".`
    : `${removedUser.username} was removed from the group "${conversation.name}" by ${req.user.username}.`;

  await notifyMany([
    ...(conversation.isChannel ? [] : remainingIds)
      .filter((id) => id !== idOf(req.user._id))
      .map((id) => ({
        recipient: id,
        type: isRemovingSelf ? "groupLeave" : "groupMemberRemoved",
        content,
        relatedEntity: conversation._id,
        relatedUser: req.user._id,
      })),
    ...(isRemovingSelf
      ? []
      : [
        {
          recipient: userIdToRemove,
          type: "groupMemberRemoved",
          content: conversation.isChannel
            ? `You were removed from #${conversation.name} by ${req.user.username}.`
            : content,
          relatedEntity: conversation._id,
          relatedUser: req.user._id,
        },
      ]),
  ]);

  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res
    .status(200)
    .json(await loadConversationForUser(conversation._id, req.user._id));
};

// Delete Group
exports.deleteGroup = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getAdminGroup(req, res, conversationId);
  if (!conversation) return;

  const memberIds = conversation.members.map(idOf);
  const files = await collectFileUrls(conversation._id);

  await Message.deleteMany({ conversation: conversation._id });
  await Webhook.deleteMany({ conversation: conversation._id });
  await Conversation.findByIdAndDelete(conversation._id);
  scheduleFileCleanup([...files, conversation.groupAvatar]);
  removeUsersFromConversationRoom(memberIds, conversation._id);

  await notifyMany(
    memberIds
      .filter((id) => id !== idOf(req.user._id))
      .map((id) => ({
        recipient: id,
        type: "groupDeleted",
        content: `Group "${conversation.name}" was deleted by ${req.user.username}.`,
        relatedEntity: conversation._id,
        relatedUser: req.user._id,
      })),
  );
  emitToUsers(memberIds, "conversationDeleted", {
    conversationId: conversation._id,
  });

  res.status(200).json({ message: "Group deleted successfully" });
};

// Mark all messages in a conversation as read
exports.markAllAsRead = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return;

  const userId = req.user._id;
  const sendReceipts = req.user.privacy?.sendReadReceipts !== false;

  // Always clear unread count for this viewer locally and across their open tabs.
  setUserSetting(conversation, userId, { unreadClearedAt: new Date(), markedUnreadFrom: null });
  await conversation.save({ timestamps: false });
  emitToUsers([userId], "conversationRead", {
    conversationId: conversation._id,
    userId,
    isSelfSync: true,
  });

  if (sendReceipts || conversation.isGroupChat) {
    const now = new Date();
    await Message.updateMany(
      { conversation: conversation._id, readBy: { $ne: userId } },
      {
        $addToSet: { readBy: userId },
        $push: { readReceipts: { user: userId, readAt: now } },
      },
    );

    emitToUsers(
      conversation.members.filter((m) => idOf(m) !== idOf(userId)),
      "conversationRead",
      { conversationId: conversation._id, userId, readAt: now },
    );
  }

  res.status(200).json({ message: "Messages marked as read" });
};

// Mark a specific message as read
exports.markMessageAsRead = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) {
    return res.status(400).json({ message: "Invalid message ID" });
  }

  const message = await Message.findById(messageId).select("conversation readBy");
  if (!message) {
    return res.status(404).json({ message: "Message not found" });
  }
  const conversation = await getMemberConversation(
    req,
    res,
    String(message.conversation),
  );
  if (!conversation) return;

  setUserSetting(conversation, req.user._id, { unreadClearedAt: new Date(), markedUnreadFrom: null });
  await conversation.save({ timestamps: false });

  const sendReceipts = req.user.privacy?.sendReadReceipts !== false;
  if (!sendReceipts && !conversation.isGroupChat) {
    return res.status(200).json(message);
  }

  const now = new Date();
  const alreadyRead = (message.readBy || []).some((id) => idOf(id) === idOf(req.user._id));
  const updatedMessage = alreadyRead
    ? await Message.findById(messageId)
    : await Message.findByIdAndUpdate(
        messageId,
        {
          $addToSet: { readBy: req.user._id },
          $push: { readReceipts: { user: req.user._id, readAt: now } },
        },
        { new: true },
      );

  emitToUsers(
    conversation.members.filter((m) => idOf(m) !== idOf(req.user._id)),
    "messageRead",
    {
      messageId,
      userId: req.user._id,
      conversationId: conversation._id,
      readAt: now,
    },
  );

  res.status(200).json(updatedMessage);
};

// Get all group members
exports.getGroupMembers = async (req, res) => {
  const conversation = await getMemberConversation(
    req,
    res,
    req.params.conversationId,
  );
  if (!conversation) return;
  await conversation.populate("members", MEMBER_FIELDS);
  res.status(200).json(conversation.members);
};

exports.getGroupAvatar = async (req, res) => {
  const conversation = await getMemberConversation(
    req,
    res,
    req.params.conversationId,
  );
  if (!conversation) return;
  res.status(200).json({ groupAvatar: conversation.groupAvatar });
};

exports.getGroupName = async (req, res) => {
  const conversation = await getMemberConversation(
    req,
    res,
    req.params.conversationId,
  );
  if (!conversation) return;
  res.status(200).json({ name: conversation.name });
};

exports.getGroupAdmin = async (req, res) => {
  const conversation = await getMemberConversation(
    req,
    res,
    req.params.conversationId,
  );
  if (!conversation) return;
  await conversation.populate("admin", MEMBER_FIELDS);
  res.status(200).json(conversation.admin);
};

// Update group avatar (multipart upload field "avatar")
exports.updateGroupAvatar = async (req, res) => {
  const conversation = await getAdminGroup(req, res, req.params.conversationId);
  if (!conversation) return;

  let newAvatar = null;
  if (req.file) {
    newAvatar = `/uploads/avatars/${req.file.filename}`;
  } else if (
    typeof req.body?.groupAvatar === "string" &&
    req.body.groupAvatar.startsWith("/uploads/")
  ) {
    newAvatar = req.body.groupAvatar;
  }
  if (!newAvatar) {
    return res.status(400).json({ message: "An avatar image is required." });
  }

  const oldAvatar = conversation.groupAvatar;
  conversation.groupAvatar = newAvatar;
  await conversation.save();
  if (oldAvatar && oldAvatar !== newAvatar) scheduleFileCleanup(oldAvatar);

  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res
    .status(200)
    .json(await loadConversationForUser(conversation._id, req.user._id));
};

exports.clearConversationMessages = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return;

  const scope = req.query.scope === "everyone" ? "everyone" : "me";
  if (scope === "everyone") {
    if (conversation.isGroupChat && !isGroupAdmin(conversation, req.user._id)) {
      return res.status(403).json({ message: "Only a group admin can clear this group for everyone." });
    }
    const files = await collectFileUrls(conversation._id);
    await Message.deleteMany({ conversation: conversation._id });
    await Conversation.updateOne(
      { _id: conversation._id },
      { lastMessage: null },
    );
    scheduleFileCleanup(files);

    emitToUsers(conversation.members, "conversationCleared", {
      conversationId: conversation._id,
    });
    return res.status(200).json({ message: "Conversation cleared for everyone", scope: "everyone" });
  }

  // Clear for current user only
  const now = new Date();
  setUserSetting(conversation, req.user._id, {
    clearedBefore: now,
    unreadClearedAt: now,
  });
  await conversation.save({ timestamps: false });
  emitToUsers([req.user._id], "conversationCleared", {
    conversationId: conversation._id,
  });

  res
    .status(200)
    .json({ message: "Conversation messages cleared for you", scope: "me" });
};

exports.deleteConversation = async (req, res) => {
  const { conversationId } = req.params;
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return;

  // Default to deleting for self in 1:1 chats unless ?scope=everyone is explicitly passed.
  const scope =
    req.query.scope === "everyone"
      ? "everyone"
      : req.query.scope === "me"
        ? "me"
        : conversation.isGroupChat
          ? "everyone"
          : "me";

  if (scope === "me") {
    const now = new Date();
    setUserSetting(conversation, req.user._id, {
      isHidden: true,
      clearedBefore: now,
      unreadClearedAt: now,
      isPinned: false,
    });
    await conversation.save({ timestamps: false });
    emitToUsers([req.user._id], "conversationDeleted", {
      conversationId: conversation._id,
    });
    return res.status(200).json({ message: "Conversation deleted for you", scope: "me" });
  }

  if (
    conversation.isGroupChat &&
    !isGroupAdmin(conversation, req.user._id)
  ) {
    return res
      .status(403)
      .json({ message: "Only a group admin can delete the group." });
  }

  const memberIds = conversation.members.map(idOf);
  const files = await collectFileUrls(conversation._id);

  await Message.deleteMany({ conversation: conversation._id });
  await Webhook.deleteMany({ conversation: conversation._id });
  await Conversation.findByIdAndDelete(conversation._id);
  scheduleFileCleanup([...files, conversation.groupAvatar]);
  removeUsersFromConversationRoom(memberIds, conversation._id);

  const name = conversation.name || "Chat";
  await notifyMany(
    memberIds
      .filter((id) => id !== idOf(req.user._id))
      .map((id) => ({
        recipient: id,
        type: conversation.isGroupChat ? "groupDeleted" : "conversationDeleted",
        content: `${name} was deleted by ${req.user.username}.`,
        relatedEntity: conversation._id,
        relatedUser: req.user._id,
      })),
  );
  emitToUsers(memberIds, "conversationDeleted", {
    conversationId: conversation._id,
  });

  res.status(200).json({ message: "Conversation deleted successfully" });
};

// Per-user preferences: stored in conversation.userSettings, not shared.
const updateUserPreference = async (req, res, buildPatch) => {
  const conversation = await getMemberConversation(
    req,
    res,
    req.params.conversationId,
  );
  if (!conversation) return;

  const patch = buildPatch(getUserSettings(conversation, req.user._id));
  if (!patch) return res.status(400).json({ message: "Invalid value" });

  setUserSetting(conversation, req.user._id, patch);
  // Personal preferences must not reorder the chat for everyone.
  await conversation.save({ timestamps: false });

  const updated = await loadConversationForUser(conversation._id, req.user._id);
  emitToUsers([req.user._id], "conversationUpdated", updated);
  res.status(200).json(updated);
};

exports.updateConversationCategory = (req, res) =>
  updateUserPreference(req, res, () => {
    const category = typeof req.body?.category === "string" ? req.body.category.trim().slice(0, 40) : "personal";
    return category ? { category } : null;
  });

exports.updateConversationWallpaper = (req, res) =>
  updateUserPreference(req, res, () => {
    const wallpaper = typeof req.body?.wallpaper === "string" ? req.body.wallpaper.trim().slice(0, 40) : "";
    return { wallpaper };
  });

// PUT /api/conversations/group/:conversationId/details  { description?, rules? }
exports.updateGroupDetails = async (req, res) => {
  const conversation = await getAdminGroup(req, res, req.params.conversationId);
  if (!conversation) return;

  const { description, rules } = req.body || {};
  if (description !== undefined) {
    if (typeof description !== "string" || description.length > 500) {
      return res.status(400).json({ message: "Description must be 500 characters or fewer." });
    }
    conversation.description = description.trim();
  }
  if (rules !== undefined) {
    if (typeof rules !== "string" || rules.length > 1000) {
      return res.status(400).json({ message: "Rules must be 1000 characters or fewer." });
    }
    conversation.rules = rules.trim();
  }

  await conversation.save();
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.status(200).json(await loadConversationForUser(conversation._id, req.user._id));
};

// GET /api/conversations/:conversationId/export?format=txt|json
exports.exportConversation = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;

  const { clearedBefore } = getUserSettings(conversation, req.user._id);
  const now = new Date();
  const filter = {
    conversation: conversation._id,
    deletedFor: { $ne: req.user._id },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    ...(clearedBefore && { timestamp: { $gt: new Date(clearedBefore) } }),
  };

  const messages = await populateMessageQuery(
    Message.find(filter).sort({ timestamp: 1 }).limit(5000),
  ).lean();

  const format = req.query.format === "json" ? "json" : "txt";
  const safeName = (conversation.name || "vynora-chat").replace(/[^a-zA-Z0-9_-]/g, "_");

  if (format === "json") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}.json"`);
    return res.status(200).send(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          conversation: {
            _id: conversation._id,
            name: conversation.name,
            isGroupChat: conversation.isGroupChat,
          },
          messages: messages.map((m) => ({
            sender: m.botName || m.sender?.username || "Unknown",
            isThreadReply: Boolean(m.threadRoot),
            type: m.type,
            content: m.content || "",
            fileName: m.fileName || null,
            timestamp: m.timestamp,
          })),
        },
        null,
        2,
      ),
    );
  }

  const lines = messages.map((m) => {
    const ts = new Date(m.timestamp || m.createdAt).toLocaleString();
    const who = `${m.threadRoot ? "↳ " : ""}${m.botName || m.sender?.username || "Unknown"}`;
    const body = m.content || (m.fileName ? `[${m.type}: ${m.fileName}]` : `[${m.type}]`);
    return `[${ts}] ${who}: ${body}`;
  });
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}.txt"`);
  return res.status(200).send(lines.join("\n"));
};

exports.archiveConversation = (req, res) =>
  updateUserPreference(req, res, (current) => ({
    isArchived: !current.isArchived,
  }));

exports.pinConversation = (req, res) =>
  updateUserPreference(req, res, (current) => ({
    isPinned: !current.isPinned,
  }));

// GET /api/conversations/:conversationId/media
// Everything shared in a chat, for the info panel: counts + the latest items.
exports.getSharedMedia = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;

  const LIMIT = 12;
  const base = { conversation: conversation._id };
  const isVoice = { type: "audio", fileName: /^voice-message/ };

  const groups = {
    photos: { ...base, type: "image" },
    videos: { ...base, type: "video" },
    files: { ...base, type: "file" },
    audio: { ...base, type: "audio", fileName: { $not: /^voice-message/ } },
    voice: { ...base, ...isVoice },
    links: { ...base, type: "text", content: /https?:\/\/\S+/ },
  };

  const entries = await Promise.all(
    Object.entries(groups).map(async ([key, query]) => {
      const [count, items] = await Promise.all([
        Message.countDocuments(query),
        Message.find(query)
          .sort({ timestamp: -1 })
          .limit(LIMIT)
          .select("fileUrl fileName fileSize content timestamp")
          .lean(),
      ]);
      const shaped =
        key === "links"
          ? items.map((m) => ({ _id: m._id, url: m.content.match(/https?:\/\/\S+/)[0], timestamp: m.timestamp }))
          : items.map(({ content, ...rest }) => rest);
      return [key, { count, items: shaped }];
    }),
  );

  res.json(Object.fromEntries(entries));
};

// PUT /api/conversations/:conversationId/mute  { muted?: boolean, durationMinutes?: number | null }
exports.muteConversation = (req, res) =>
  updateUserPreference(req, res, (current) => {
    const nextMuted =
      req.body?.muted !== undefined ? Boolean(req.body.muted) : !current.isMuted;
    if (!nextMuted) return { isMuted: false, mutedUntil: null };
    const mins = Number(req.body?.durationMinutes);
    const mutedUntil =
      Number.isFinite(mins) && mins > 0
        ? new Date(Date.now() + mins * 60 * 1000)
        : null;
    return { isMuted: true, mutedUntil };
  });

// PUT /api/conversations/:conversationId/draft  { draft, draftReplyTo? }
exports.saveDraft = (req, res) =>
  updateUserPreference(req, res, () => {
    const draft = typeof req.body?.draft === "string" ? req.body.draft.slice(0, 5000) : "";
    const draftReplyTo =
      req.body?.draftReplyTo && isValidObjectId(req.body.draftReplyTo)
        ? req.body.draftReplyTo
        : null;
    return { draft, draftReplyTo };
  });

// PUT /api/conversations/:conversationId/disappearing  { duration: seconds (0 = off) }
exports.setDisappearingDuration = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;

  if (conversation.isGroupChat && !isGroupAdmin(conversation, req.user._id)) {
    return res.status(403).json({ message: "Only a group admin can change disappearing messages." });
  }

  const ALLOWED_DURATIONS = [0, 30, 300, 3600, 86400, 604800];
  const duration = Number(req.body?.duration ?? 0);
  if (!ALLOWED_DURATIONS.includes(duration)) {
    return res.status(400).json({ message: "Unsupported disappearing message timer." });
  }

  conversation.disappearingDuration = duration;
  await conversation.save({ timestamps: false });
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// PUT /api/conversations/:conversationId/messages/:messageId/pin
exports.togglePinMessage = async (req, res) => {
  const { conversationId, messageId } = req.params;
  const conversation = await getMemberConversation(req, res, conversationId);
  if (!conversation) return;

  if (!isValidObjectId(messageId)) {
    return res.status(400).json({ message: "Invalid message ID" });
  }
  const message = await Message.findOne({ _id: messageId, conversation: conversation._id });
  if (!message) return res.status(404).json({ message: "Message not found" });

  if (conversation.isGroupChat && !isGroupAdmin(conversation, req.user._id)) {
    return res.status(403).json({ message: "Only a group admin can pin messages." });
  }

  const existingIdx = (conversation.pinnedMessages || []).findIndex(
    (p) => idOf(p.message) === String(messageId),
  );
  if (existingIdx >= 0) {
    conversation.pinnedMessages.splice(existingIdx, 1);
  } else {
    conversation.pinnedMessages.unshift({
      message: message._id,
      pinnedBy: req.user._id,
      pinnedAt: new Date(),
    });
    if (conversation.pinnedMessages.length > 10) {
      conversation.pinnedMessages = conversation.pinnedMessages.slice(0, 10);
    }
  }
  await conversation.save({ timestamps: false });
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// PUT /api/conversations/group/:conversationId/admins  { userId, isAdmin }
exports.updateGroupAdmins = async (req, res) => {
  const conversation = await getAdminGroup(req, res, req.params.conversationId);
  if (!conversation) return;

  const { userId: targetId, isAdmin: makeAdmin } = req.body || {};
  if (!isValidObjectId(targetId) || !isMember(conversation, targetId)) {
    return res.status(400).json({ message: "Target user must be a group member." });
  }

  const adminSet = new Set((conversation.admins || []).map(idOf));
  if (conversation.admin) adminSet.add(idOf(conversation.admin));

  if (makeAdmin) {
    adminSet.add(String(targetId));
  } else {
    if (adminSet.size <= 1 && adminSet.has(String(targetId))) {
      return res.status(400).json({ message: "A group must have at least one admin." });
    }
    adminSet.delete(String(targetId));
  }

  const nextAdmins = [...adminSet];
  conversation.admins = nextAdmins;
  conversation.admin = nextAdmins[0];
  await conversation.save();

  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// PUT /api/conversations/group/:conversationId/settings  { onlyAdminsCanPost }
exports.updateGroupSettings = async (req, res) => {
  const conversation = await getAdminGroup(req, res, req.params.conversationId);
  if (!conversation) return;

  if (typeof req.body?.onlyAdminsCanPost === "boolean") {
    conversation.onlyAdminsCanPost = req.body.onlyAdminsCanPost;
  }
  await conversation.save();
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// POST /api/conversations/group/:conversationId/invite-link
exports.generateInviteLink = async (req, res) => {
  const conversation = await getAdminGroup(req, res, req.params.conversationId);
  if (!conversation) return;

  conversation.inviteCode = crypto.randomBytes(6).toString("base64url");
  conversation.inviteCodeCreatedAt = new Date();
  await conversation.save();

  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// DELETE /api/conversations/group/:conversationId/invite-link
exports.revokeInviteLink = async (req, res) => {
  const conversation = await getAdminGroup(req, res, req.params.conversationId);
  if (!conversation) return;

  conversation.inviteCode = undefined;
  conversation.inviteCodeCreatedAt = undefined;
  await conversation.save();

  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// GET /api/conversations/invite/:inviteCode
exports.previewInvite = async (req, res) => {
  const code = typeof req.params.inviteCode === "string" ? req.params.inviteCode.trim() : "";
  if (!code) return res.status(400).json({ message: "Invalid invite code." });

  const conversation = await Conversation.findOne({ isGroupChat: true, inviteCode: code })
    .select("name groupAvatar members isGroupChat isChannel workspace inviteCode")
    .populate("members", "username avatar firstName lastName");
  if (!conversation) return res.status(404).json({ message: "Invite link is invalid or revoked." });

  res.json({
    _id: conversation._id,
    name: conversation.name,
    groupAvatar: conversation.groupAvatar,
    memberCount: conversation.members.length,
    isChannel: Boolean(conversation.isChannel),
    isGuestInvite: Boolean(conversation.workspace),
    isMember: isMember(conversation, req.user._id),
  });
};

// POST /api/conversations/invite/:inviteCode/join
exports.joinByInvite = async (req, res) => {
  const code = typeof req.params.inviteCode === "string" ? req.params.inviteCode.trim() : "";
  if (!code) return res.status(400).json({ message: "Invalid invite code." });

  const conversation = await Conversation.findOne({ isGroupChat: true, inviteCode: code });
  if (!conversation) return res.status(404).json({ message: "Invite link is invalid or revoked." });

  if (!isMember(conversation, req.user._id)) {
    if (conversation.archivedAt) {
      return res.status(403).json({ message: "This channel is archived." });
    }
    const isExternalGuest =
      Boolean(conversation.workspace) && !(await loadWorkspaceRole(conversation.workspace, req.user._id));
    conversation.members.addToSet(req.user._id);
    if (isExternalGuest) conversation.guestMembers.addToSet(req.user._id);
    await conversation.save();
    joinUsersToConversationRoom([req.user._id], conversation._id);

    const full = await populateConversation(Conversation.findById(conversation._id));
    full.members.forEach((member) => {
      emitToUsers(
        [member._id],
        idOf(member) === idOf(req.user._id) ? "conversationAdded" : "groupDetailsUpdated",
        serializeForUser(full, member._id),
      );
    });
  }

  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// PUT /api/conversations/:conversationId/notify-level  { level: "all" | "mentions" | "off" }
exports.setNotifyLevel = (req, res) =>
  updateUserPreference(req, res, () => {
    const level = req.body?.level;
    return ["all", "mentions", "off"].includes(level) ? { notifyLevel: level } : null;
  });

// PUT /api/conversations/:conversationId/mark-unread  { messageId }
exports.markUnread = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const { messageId } = req.body || {};
  const message =
    isValidObjectId(messageId) &&
    (await Message.findOne({ _id: messageId, conversation: conversation._id }).select("timestamp"));
  if (!message) return res.status(404).json({ message: "Message not found" });

  setUserSetting(conversation, req.user._id, { markedUnreadFrom: message.timestamp });
  await conversation.save({ timestamps: false });
  const updated = await loadConversationForUser(conversation._id, req.user._id);
  emitToUsers([req.user._id], "conversationUpdated", updated);
  res.json(updated);
};

// PUT /api/conversations/:conversationId/notification-level  { notificationLevel, keywordAlerts }
exports.updateNotificationLevel = (req, res) =>
  updateUserPreference(req, res, () => {
    const patch = {};
    const { notificationLevel, keywordAlerts } = req.body || {};
    if (notificationLevel !== undefined) {
      if (!["all", "mentions", "muted"].includes(notificationLevel)) return null;
      patch.notificationLevel = notificationLevel;
      patch.notifyLevel = notificationLevel === "muted" ? "off" : notificationLevel;
      patch.isMuted = notificationLevel === "muted";
      if (!patch.isMuted) patch.mutedUntil = null;
    }
    if (keywordAlerts !== undefined) {
      const list = Array.isArray(keywordAlerts)
        ? keywordAlerts
        : String(keywordAlerts).split(",");
      patch.keywordAlerts = [
        ...new Set(
          list
            .map((k) => String(k || "").trim().slice(0, 40))
            .filter(Boolean),
        ),
      ].slice(0, 20);
    }
    return Object.keys(patch).length ? patch : null;
  });

// PUT /api/conversations/:conversationId/notes  { notes }
exports.updateNotes = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const notes = typeof req.body?.notes === "string" ? req.body.notes.slice(0, 8000) : "";
  conversation.notes = notes;
  await conversation.save({ timestamps: false });
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// GET /api/conversations/tasks/mine : tasks assigned to you, and your own
// unassigned ones, across every chat.
exports.listMyTasks = async (req, res) => {
  const me = String(req.user._id);
  const conversations = await Conversation.find({
    members: req.user._id,
    $or: [{ "tasks.assignee": req.user._id }, { "tasks.createdBy": req.user._id }],
  })
    .select("name isChannel isGroupChat isSaved tasks")
    .lean();

  const tasks = conversations.flatMap(({ tasks: list, ...conversation }) =>
    list
      .filter((task) => String(task.assignee || task.createdBy) === me)
      .map((task) => ({ ...task, conversation })),
  );
  res.json(tasks.sort(compareTasks));
};

// POST /api/conversations/:conversationId/tasks  { text, assigneeId?, dueAt? }
exports.addTask = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, MAX_TASK_TEXT) : "";
  if (!text) return res.status(400).json({ message: "Task text is required." });
  const { patch, error } = parseTaskDetails(conversation, req.body);
  if (error) return res.status(400).json({ message: error });

  conversation.tasks.push({
    text,
    done: false,
    createdBy: req.user._id,
    updatedAt: new Date(),
    ...patch,
  });
  await conversation.save({ timestamps: false });
  await notifyAssignee(conversation, conversation.tasks[conversation.tasks.length - 1], req.user);
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.status(201).json(await loadConversationForUser(conversation._id, req.user._id));
};

// PUT /api/conversations/:conversationId/tasks/:taskId  { done, text, assigneeId, dueAt }
exports.updateTask = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const task = conversation.tasks.id(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found." });

  const { patch, error } = parseTaskDetails(conversation, req.body);
  if (error) return res.status(400).json({ message: error });
  const previousAssignee = String(task.assignee || "");
  const previousDue = task.dueAt?.getTime() || 0;

  if (typeof req.body?.done === "boolean") task.done = req.body.done;
  if (typeof req.body?.text === "string" && req.body.text.trim()) {
    task.text = req.body.text.trim().slice(0, MAX_TASK_TEXT);
  }
  Object.assign(task, patch);
  // A new due date deserves a new reminder.
  if ((task.dueAt?.getTime() || 0) !== previousDue) task.reminderSentAt = null;
  task.updatedAt = new Date();
  await conversation.save({ timestamps: false });
  if (String(task.assignee || "") !== previousAssignee) {
    await notifyAssignee(conversation, task, req.user);
  }
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};

// DELETE /api/conversations/:conversationId/tasks/:taskId
exports.deleteTask = async (req, res) => {
  const conversation = await getMemberConversation(req, res, req.params.conversationId);
  if (!conversation) return;
  const task = conversation.tasks.id(req.params.taskId);
  if (!task) return res.status(404).json({ message: "Task not found." });

  task.deleteOne();
  await conversation.save({ timestamps: false });
  await emitConversationToMembers(conversation._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(conversation._id, req.user._id));
};
