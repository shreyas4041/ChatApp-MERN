const validator = require("validator");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const CallLog = require("../models/CallLog");
const Recording = require("../models/Recording");
const FriendRequest = require("../models/FriendRequest");
const PushSubscription = require("../models/PushSubscription");
const ScheduledMessage = require("../models/ScheduledMessage");
const MessageReminder = require("../models/MessageReminder");
const Story = require("../models/Story");
const PollVote = require("../models/PollVote");
const MeetingMessage = require("../models/MeetingMessage");
const Workspace = require("../models/Workspace");
const Webhook = require("../models/Webhook");
const {
  destroyWorkspace,
  removeFromWorkspaceChannels,
  announceWorkspace,
} = require("../services/workspaceService");
const { emitConversationToMembers } = require("../utils/conversationService");
const { emitToUsers, getIo } = require("../socketSetup");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const Session = require("../models/Session");
const { cancelRequestsBetween, refreshPeople } = require("../services/friendService");
const { normalizePhone } = require("../utils/phone");
const { escapeRegex, isValidObjectId } = require("../utils/validation");
const { applyPrivacy, canViewerSeePresence } = require("../utils/privacy");

// Fields other users are allowed to see. Never expose friends/blockedUsers.
const PUBLIC_USER_FIELDS =
  "username avatar email firstName lastName gender online lastSeen status";
const PRIVACY_QUERY_FIELDS = `${PUBLIC_USER_FIELDS} privacy friends`;

// Get all users (for contact list, excluding self)
exports.getAllUsers = async (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  // People who blocked me don't show up in my search.
  const filter = {
    _id: { $ne: req.user._id },
    blockedUsers: { $ne: req.user._id },
    deletedAt: null,
  };

  if (search) {
    const pattern = new RegExp(escapeRegex(search.slice(0, 50)), "i");
    filter.$or = [
      { username: pattern },
      { email: pattern },
      { firstName: pattern },
      { lastName: pattern },
    ];
    // Mobile numbers are private: only an exact match finds a person.
    const phone = normalizePhone(search);
    if (phone) filter.$or.push({ phone });
  }

  const users = await User.find(filter).select(PRIVACY_QUERY_FIELDS).limit(100);
  res.json(users.map((u) => applyPrivacy(u, req.user._id)));
};

exports.updateUserProfile = async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  const { username, email, phone, firstName, lastName, gender, password } =
    req.body;
  for (const [name, value] of Object.entries({
    username,
    email,
    phone,
    firstName,
    lastName,
    gender,
    password,
  })) {
    if (value !== undefined && typeof value !== "string") {
      return res.status(400).json({ message: `Invalid ${name}` });
    }
  }

  if (username && username.trim() !== user.username) {
    const usernameExists = await User.findOne({ username: username.trim() });
    if (usernameExists) {
      return res.status(400).json({ message: "Username already taken." });
    }
    user.username = username.trim();
  }

  if (email) {
    const normalizedEmail = email.trim().toLowerCase();
    if (!validator.isEmail(normalizedEmail)) {
      return res.status(400).json({ message: "Invalid email address." });
    }
    if (normalizedEmail !== user.email) {
      const emailExists = await User.findOne({ email: normalizedEmail });
      if (emailExists) {
        return res
          .status(400)
          .json({ message: "Email address already registered." });
      }
      user.email = normalizedEmail;
    }
  }

  if (phone !== undefined) {
    if (phone === "") {
      user.phone = undefined; // remove the number
    } else {
      const normalizedPhone = normalizePhone(phone);
      if (!normalizedPhone) {
        return res.status(400).json({
          message: "Enter a valid mobile number with country code, e.g. +919876543210.",
        });
      }
      if (normalizedPhone !== user.phone) {
        if (await User.findOne({ phone: normalizedPhone })) {
          return res
            .status(400)
            .json({ message: "That mobile number is already registered." });
        }
        user.phone = normalizedPhone;
      }
    }
  }

  if (firstName !== undefined) user.firstName = firstName;
  if (lastName !== undefined) user.lastName = lastName;
  if (gender !== undefined) user.gender = gender;

  let oldAvatar = null;
  if (req.file) {
    oldAvatar = user.avatar;
    user.avatar = `/uploads/avatars/${req.file.filename}`;
  }

  if (password) {
    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters long." });
    }
    user.password = password; // pre("save") middleware will hash this
  }

  const updatedUser = await user.save();

  // A new password signs every other device out.
  if (password) {
    const others = await Session.find({
      user: user._id,
      _id: { $ne: req.sessionId },
    }).select("_id");
    await Session.deleteMany({ _id: { $in: others.map((s) => s._id) } });
    others.forEach((s) => {
      getIo().to(`session:${s._id}`).emit("sessionRevoked", { sessionId: String(s._id) });
      getIo().in(`session:${s._id}`).disconnectSockets(true);
    });
  }

  // Remove the replaced avatar from disk in the background.
  if (oldAvatar && oldAvatar !== updatedUser.avatar) {
    scheduleFileCleanup(oldAvatar);
  }

  res.json({
    _id: updatedUser._id,
    firstName: updatedUser.firstName,
    lastName: updatedUser.lastName,
    username: updatedUser.username,
    email: updatedUser.email,
    phone: updatedUser.phone,
    avatar: updatedUser.avatar,
    gender: updatedUser.gender,
  });
};

exports.blockUser = async (req, res) => {
  const { userIdToBlock } = req.body;
  const userId = req.user._id;

  if (!isValidObjectId(userIdToBlock)) {
    return res.status(400).json({ message: "Invalid user id" });
  }
  if (userId.toString() === userIdToBlock) {
    return res.status(400).json({ message: "Cannot block yourself" });
  }
  if (!(await User.exists({ _id: userIdToBlock }))) {
    return res.status(404).json({ message: "User not found" });
  }

  await User.updateOne(
    { _id: userId },
    { $addToSet: { blockedUsers: userIdToBlock } },
  );

  emitToUsers([userIdToBlock], "blockedByUser", { blockedBy: userId });
  await cancelRequestsBetween(userId, userIdToBlock);
  refreshPeople([userId, userIdToBlock]);
  res.status(200).json({ message: "User blocked successfully" });
};

exports.unblockUser = async (req, res) => {
  const { userIdToUnblock } = req.body;
  const userId = req.user._id;

  if (!isValidObjectId(userIdToUnblock)) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  await User.updateOne(
    { _id: userId },
    { $pull: { blockedUsers: userIdToUnblock } },
  );

  emitToUsers([userIdToUnblock], "unblockedByUser", { unblockedBy: userId });
  refreshPeople([userId]);
  res.status(200).json({ message: "User unblocked successfully" });
};

// Profiles of the people I have blocked.
exports.getBlockedUsers = async (req, res) => {
  const me = await User.findById(req.user._id)
    .select("blockedUsers")
    .populate("blockedUsers", "username avatar firstName lastName");
  res.json(me?.blockedUsers || []);
};

exports.updateStatus = async (req, res) => {
  const userId = req.user._id;
  const { text = "", emoji = "" } = req.body;

  if (
    typeof text !== "string" ||
    typeof emoji !== "string" ||
    text.length > 100
  ) {
    return res.status(400).json({ message: "Invalid status" });
  }

  const user = await User.findByIdAndUpdate(
    userId,
    {
      status: { text, emoji, updatedAt: new Date() },
      lastSeen: new Date(),
    },
    { new: true, runValidators: true },
  ).select(PUBLIC_USER_FIELDS);

  try {
    getIo().emit("userStatusUpdated", { userId, status: user.status });
  } catch (_err) {
    /* socket server optional in tests */
  }

  res.json(user);
};

// PUT /api/users/privacy  { showOnlineStatus?, showLastSeen?, sendReadReceipts?, dnd? }
exports.updatePrivacy = async (req, res) => {
  const LEVELS = ["everyone", "friends", "nobody"];
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const { showOnlineStatus, showLastSeen, sendReadReceipts, dnd } = req.body || {};

  const user = await User.findById(req.user._id);
  if (!user) return res.status(404).json({ message: "User not found" });

  user.privacy = user.privacy || {};
  if (showOnlineStatus !== undefined) {
    if (!LEVELS.includes(showOnlineStatus)) {
      return res.status(400).json({ message: "Invalid showOnlineStatus value" });
    }
    user.privacy.showOnlineStatus = showOnlineStatus;
  }
  if (showLastSeen !== undefined) {
    if (!LEVELS.includes(showLastSeen)) {
      return res.status(400).json({ message: "Invalid showLastSeen value" });
    }
    user.privacy.showLastSeen = showLastSeen;
  }
  if (sendReadReceipts !== undefined) {
    user.privacy.sendReadReceipts = Boolean(sendReadReceipts);
  }
  if (dnd !== undefined && typeof dnd === "object" && dnd !== null) {
    user.privacy.dnd = user.privacy.dnd || {};
    if (dnd.enabled !== undefined) user.privacy.dnd.enabled = Boolean(dnd.enabled);
    if (typeof dnd.start === "string" && HHMM.test(dnd.start)) user.privacy.dnd.start = dnd.start;
    if (typeof dnd.end === "string" && HHMM.test(dnd.end)) user.privacy.dnd.end = dnd.end;
    // Needed to read the hours in the person's own time zone.
    if (Number.isInteger(dnd.tzOffset) && Math.abs(dnd.tzOffset) <= 14 * 60) {
      user.privacy.dnd.tzOffset = dnd.tzOffset;
    }
  }

  await user.save();

  // Notify online sockets with per-viewer presence visibility.
  try {
    const io = getIo();
    const userId = String(user._id);
    for (const [, sock] of io.sockets.sockets) {
      if (sock.userId === userId) continue;
      const canSeeOnline = canViewerSeePresence(user, sock.userId, "showOnlineStatus");
      const canSeeLastSeen = canViewerSeePresence(user, sock.userId, "showLastSeen");
      sock.emit("userStatusChanged", {
        userId,
        online: canSeeOnline ? user.online : false,
        lastSeen: canSeeLastSeen ? user.lastSeen : null,
      });
    }
  } catch (_err) {
    /* socket server may not be initialized in unit tests */
  }

  res.json({ privacy: user.privacy });
};

// PUT /api/users/preferences  { chatFolders?, chatWallpaper? }
exports.updateChatPreferences = async (req, res) => {
  const { chatFolders, chatWallpaper } = req.body || {};
  const user = await User.findById(req.user._id);
  if (!user) return res.status(404).json({ message: "User not found" });

  if (chatFolders !== undefined) {
    if (!Array.isArray(chatFolders) || chatFolders.length > 12) {
      return res.status(400).json({ message: "Provide up to 12 custom folders." });
    }
    const clean = [];
    const seen = new Set();
    for (const folder of chatFolders) {
      const name = typeof folder?.name === "string" ? folder.name.trim().slice(0, 30) : "";
      if (!name) continue;
      const id =
        typeof folder?.id === "string" && folder.id.trim()
          ? folder.id.trim().slice(0, 40)
          : name.toLowerCase().replace(/[^a-z0-9-_]/g, "-").slice(0, 30) || `folder-${clean.length + 1}`;
      if (seen.has(id)) continue;
      seen.add(id);
      clean.push({ id, name });
    }
    user.chatFolders = clean;
  }

  if (chatWallpaper !== undefined) {
    if (typeof chatWallpaper !== "string" || chatWallpaper.length > 40) {
      return res.status(400).json({ message: "Invalid wallpaper value" });
    }
    user.chatWallpaper = chatWallpaper || "default";
  }

  await user.save();
  res.json({ chatFolders: user.chatFolders, chatWallpaper: user.chatWallpaper });
};

// GET /api/users/suggestions  — Friends-of-friends ranked by mutual count ("People you may know")
exports.getSuggestedUsers = async (req, res) => {
  const me = await User.findById(req.user._id).select("friends blockedUsers");
  if (!me) return res.json([]);

  const myFriends = (me.friends || []).map(String);
  const excludeSet = new Set([String(me._id), ...myFriends, ...(me.blockedUsers || []).map(String)]);

  if (myFriends.length === 0) {
    const recent = await User.find({
      _id: { $nin: [...excludeSet] },
      blockedUsers: { $ne: me._id },
      accountStatus: "active",
    })
      .select(PRIVACY_QUERY_FIELDS)
      .sort({ createdAt: -1 })
      .limit(12);
    return res.json(
      recent.map((u) => ({ ...applyPrivacy(u, me._id), mutualCount: 0, mutualFriends: [] })),
    );
  }

  const friendDocs = await User.find({ _id: { $in: myFriends } }).select(
    "username avatar firstName lastName friends",
  );
  const mutualMap = new Map(); // candidateId -> [{ _id, username, avatar }]
  for (const f of friendDocs) {
    for (const fof of f.friends || []) {
      const cid = String(fof);
      if (excludeSet.has(cid)) continue;
      if (!mutualMap.has(cid)) mutualMap.set(cid, []);
      mutualMap.get(cid).push({ _id: f._id, username: f.username, avatar: f.avatar });
    }
  }

  const candidateIds = [...mutualMap.keys()].slice(0, 40);
  if (candidateIds.length === 0) return res.json([]);

  const candidates = await User.find({
    _id: { $in: candidateIds },
    blockedUsers: { $ne: me._id },
    accountStatus: "active",
  }).select(PRIVACY_QUERY_FIELDS);

  const ranked = candidates
    .map((u) => {
      const mutuals = mutualMap.get(String(u._id)) || [];
      return {
        ...applyPrivacy(u, me._id),
        mutualCount: mutuals.length,
        mutualFriends: mutuals.slice(0, 3),
      };
    })
    .sort((a, b) => b.mutualCount - a.mutualCount)
    .slice(0, 15);

  res.json(ranked);
};

// GET /api/users/me/export  — Download JSON archive of my account data
exports.exportMyData = async (req, res) => {
  const userId = req.user._id;
  const [user, conversations, messages, callLogs, recordings, meetingMessages] = await Promise.all([
    User.findById(userId)
      .select("-password -resetPasswordTokenHash -resetPasswordExpires")
      .populate("friends", "username email firstName lastName")
      .lean(),
    Conversation.find({ members: userId })
      .select("name isGroupChat description rules createdAt updatedAt")
      .lean(),
    Message.find({ sender: userId, deletedFor: { $ne: userId } })
      .select("conversation type content fileUrl fileName timestamp")
      .sort({ timestamp: -1 })
      .limit(5000)
      .lean(),
    CallLog.find({ $or: [{ caller: userId }, { callee: userId }], hiddenFor: { $ne: userId } })
      .sort({ startedAt: -1 })
      .limit(1000)
      .lean(),
    Recording.find({ owner: userId }).sort({ createdAt: -1 }).lean(),
    MeetingMessage.find({ sender: userId }).select("meeting text createdAt").sort({ createdAt: -1 }).limit(5000).lean(),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    app: "Vynora",
    profile: user,
    conversations,
    messages,
    callLogs,
    recordings,
    meetingMessages,
  };

  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", 'attachment; filename="vynora-my-data.json"');
  res.status(200).send(JSON.stringify(payload, null, 2));
};

// DELETE /api/users/me  { password }
exports.deleteMyAccount = async (req, res) => {
  const password = req.body?.password;
  if (typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Password is required to delete your account." });
  }

  const user = await User.findById(req.user._id).select("+password");
  if (!user) return res.status(404).json({ message: "User not found" });

  // 403, not 401: a typo here must not sign the person out.
  if (!(await user.comparePassword(password))) {
    return res.status(403).json({ message: "Incorrect password." });
  }

  const userId = user._id;

  // Hand over or remove the workspaces this person owns, then leave the rest.
  const workspaces = await Workspace.find({ "members.user": userId });
  for (const workspace of workspaces) {
    const others = workspace.members.filter((m) => String(m.user) !== String(userId));
    if (!others.length) {
      await destroyWorkspace(workspace);
      continue;
    }
    if (String(workspace.owner) === String(userId)) {
      const heir = others.find((m) => m.role === "admin") || others.find((m) => m.role === "member") || others[0];
      heir.role = "owner";
      workspace.owner = heir.user;
    }
    workspace.members = others;
    workspace.userGroups.forEach((group) => group.members.pull(userId));
    await workspace.save();
    await removeFromWorkspaceChannels(workspace._id, userId);
    announceWorkspace(workspace);
  }

  // Every group they ran still needs an admin.
  const groups = await Conversation.find({ isGroupChat: true, members: userId });
  for (const group of groups) {
    group.members.pull(userId);
    group.admins.pull(userId);
    if (String(group.admin) === String(userId)) group.admin = group.admins[0] || group.members[0];
    if (group.admin) group.admins.addToSet(group.admin);
    await group.save();
    await emitConversationToMembers(group._id, "groupDetailsUpdated");
  }

  const stories = await Story.find({ author: userId }).select("mediaUrl");
  scheduleFileCleanup(stories.map((s) => s.mediaUrl).filter(Boolean));

  // Saved Messages are private to this person, so they go too.
  const saved = await Conversation.findOne({ isSaved: true, members: userId }).select("_id");
  if (saved) {
    const files = await Message.find({ conversation: saved._id, fileUrl: { $ne: null } }).select("fileUrl");
    scheduleFileCleanup(files.map((m) => m.fileUrl).filter(Boolean));
    await Message.deleteMany({ conversation: saved._id });
    await saved.deleteOne();
  }

  const sessions = await Session.find({ user: userId }).select("_id");

  await Promise.all([
    Session.deleteMany({ user: userId }),
    PushSubscription.deleteMany({ user: userId }),
    ScheduledMessage.deleteMany({ sender: userId }),
    MessageReminder.deleteMany({ user: userId }),
    PollVote.deleteMany({ user: userId }),
    MeetingMessage.deleteMany({ sender: userId }),
    Story.deleteMany({ author: userId }),
    FriendRequest.deleteMany({ $or: [{ sender: userId }, { receiver: userId }] }),
    User.updateMany({ friends: userId }, { $pull: { friends: userId, blockedUsers: userId } }),
    Webhook.deleteMany({ createdBy: userId }),
  ]);

  const oldAvatar = user.avatar;
  const suffix = String(userId).slice(-8);
  user.firstName = "Deleted";
  user.lastName = "Account";
  user.username = `deleted_${suffix}_${Date.now().toString(36)}`;
  user.email = `deleted+${suffix}.${Date.now()}@deleted.vynora.local`;
  user.phone = undefined;
  user.password = `Deleted-${Date.now()}-${Math.random()}`;
  user.avatar = "/uploads/default.jpg";
  user.status = { text: "", emoji: "" };
  user.friends = [];
  user.blockedUsers = [];
  user.chatFolders = [];
  user.deletedAt = new Date();
  user.accountStatus = "banned";
  user.banReason = "Account deleted by user";
  await user.save({ validateBeforeSave: false });

  if (oldAvatar && oldAvatar !== "/uploads/default.jpg") {
    scheduleFileCleanup(oldAvatar);
  }

  try {
    const io = getIo();
    sessions.forEach((s) => {
      io.to(`session:${s._id}`).emit("sessionRevoked", {
        sessionId: String(s._id),
        reason: "account_deleted",
      });
      io.in(`session:${s._id}`).disconnectSockets(true);
    });
  } catch (_err) {
    /* socket optional */
  }

  res.status(200).json({ message: "Your account has been deleted." });
};
