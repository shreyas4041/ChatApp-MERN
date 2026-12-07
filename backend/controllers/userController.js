const validator = require("validator");
const User = require("../models/User");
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
  const filter = { _id: { $ne: req.user._id }, blockedUsers: { $ne: req.user._id } };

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

  getIo().emit("userStatusUpdated", { userId, status: user.status });

  res.json(user);
};

// PUT /api/users/privacy  { showOnlineStatus?, showLastSeen?, sendReadReceipts? }
exports.updatePrivacy = async (req, res) => {
  const LEVELS = ["everyone", "friends", "nobody"];
  const { showOnlineStatus, showLastSeen, sendReadReceipts } = req.body || {};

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
