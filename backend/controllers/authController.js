const crypto = require("crypto");
const User = require("../models/User");
const Session = require("../models/Session");
const validator = require("validator");
const config = require("../config");
const { createSession } = require("../services/sessionService");
const { sendEmail, isSmtpConfigured } = require("../services/emailService");
const { normalizePhone } = require("../utils/phone");
const { getRestriction } = require("../utils/accountStatus");
const { recordLogin } = require("../services/loginAlertService");
const { logSecurityEvent } = require("../middleware/securityLogger");
const { isNonEmptyString } = require("../utils/validation");
const { getIo } = require("../socketSetup");

const authResponse = (user, token) => ({
  _id: user._id,
  firstName: user.firstName,
  lastName: user.lastName,
  username: user.username,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar,
  gender: user.gender,
  role: user.role,
  status: user.status || { text: "", emoji: "" },
  chatFolders: user.chatFolders || [],
  chatWallpaper: user.chatWallpaper || "default",
  accountStatus: user.accountStatus,
  privacy: user.privacy || {
    showOnlineStatus: "everyone",
    showLastSeen: "everyone",
    sendReadReceipts: true,
    dnd: { enabled: false, start: "22:00", end: "07:00" },
  },
  token,
});

exports.register = async (req, res) => {
  const {
    firstName,
    lastName,
    username,
    email: rawEmail,
    phone: rawPhone,
    password,
    gender,
  } = req.body || {};

  // Every field must be a string: non-string payloads (numbers, objects) would
  // otherwise throw or reach Mongo queries.
  if (
    ![firstName, lastName, username, rawEmail, password].every(isNonEmptyString)
  ) {
    return res.status(400).json({
      message:
        "Please provide all required fields (First Name, Last Name, Username, Email, Password).",
    });
  }
  if (gender !== undefined && typeof gender !== "string") {
    return res.status(400).json({ message: "Invalid gender value." });
  }

  const email = rawEmail.trim().toLowerCase();
  if (!validator.isEmail(email)) {
    return res
      .status(400)
      .json({ message: "Please provide a valid email address." });
  }

  let phone;
  if (rawPhone !== undefined && rawPhone !== null && rawPhone !== "") {
    phone = normalizePhone(rawPhone);
    if (!phone) {
      return res.status(400).json({
        message: "Please enter a valid mobile number with country code, e.g. +919876543210.",
      });
    }
  }

  if (password.length < 6) {
    return res
      .status(400)
      .json({ message: "Password must be at least 6 characters long." });
  }

  try {
    if (await User.findOne({ email })) {
      return res
        .status(400)
        .json({ message: "User with that email already exists" });
    }
    if (phone && (await User.findOne({ phone }))) {
      return res
        .status(400)
        .json({ message: "That mobile number is already registered" });
    }
    if (await User.findOne({ username: username.trim() })) {
      return res.status(400).json({ message: "Username is already taken" });
    }

    const user = await User.create({
      firstName,
      lastName,
      username: username.trim(),
      email,
      phone,
      password,
      gender,
    });

    const { token, session } = await createSession(user, req);
    await recordLogin(user, session, req, { firstLogin: true });
    res.status(201).json(authResponse(user, token));
  } catch (error) {
    logSecurityEvent("register_failed", { error: error.message }, req);
    if (error.code === 11000) {
      return res
        .status(400)
        .json({ message: "Email, mobile number or username is already in use" });
    }
    res.status(500).json({ message: "Server error during registration" });
  }
};

// Log in with an email address OR a mobile number.
// Body: { identifier, password } (legacy { email, password } still works).
exports.login = async (req, res) => {
  const { identifier: rawIdentifier, email: legacyEmail, password } = req.body || {};
  const identifier = rawIdentifier ?? legacyEmail;

  if (!isNonEmptyString(identifier) || !isNonEmptyString(password)) {
    return res
      .status(400)
      .json({ message: "Please provide your email or mobile number and password." });
  }

  const trimmed = identifier.trim();
  let query;
  if (trimmed.includes("@")) {
    query = { email: trimmed.toLowerCase() };
  } else {
    const phone = normalizePhone(trimmed);
    if (!phone) {
      return res
        .status(400)
        .json({ message: "Enter a valid email address or mobile number." });
    }
    query = { phone };
  }

  try {
    const user = await User.findOne(query).select("+password");

    if (user && (await user.comparePassword(password))) {
      const restriction = await getRestriction(user);
      if (restriction) {
        logSecurityEvent("login_blocked_restricted", { userId: String(user._id) }, req);
        return res.status(403).json(restriction);
      }
      const { token, session } = await createSession(user, req);
      await recordLogin(user, session, req);
      res.json(authResponse(user, token));
    } else {
      logSecurityEvent("login_failed", { identifier: trimmed }, req);
      res.status(401).json({ message: "Invalid credentials" });
    }
  } catch (error) {
    logSecurityEvent("login_error", { error: error.message }, req);
    res.status(500).json({ message: "Server error during login" });
  }
};

exports.getMe = async (req, res) => {
  // req.user is set by the protect middleware.
  // blockedByUsers lets the client disable chats where the other side blocked us.
  const blockedBy = await User.find({ blockedUsers: req.user._id }).select("_id");
  res.status(200).json({
    ...req.user.toObject(),
    blockedByUsers: blockedBy.map((u) => u._id),
  });
};

// POST /api/auth/forgot-password  { identifier | email }
exports.forgotPassword = async (req, res) => {
  const raw = req.body?.identifier ?? req.body?.email;
  if (!isNonEmptyString(raw)) {
    return res.status(400).json({ message: "Please provide your email or mobile number." });
  }

  const trimmed = raw.trim();
  let query;
  if (trimmed.includes("@")) {
    query = { email: trimmed.toLowerCase() };
  } else {
    const phone = normalizePhone(trimmed);
    if (!phone) {
      return res.status(400).json({ message: "Enter a valid email address or mobile number." });
    }
    query = { phone };
  }

  const user = await User.findOne(query);
  const genericMessage =
    "If an account matches that email or phone, password reset instructions have been sent.";

  if (!user) {
    return res.status(200).json({ message: genericMessage });
  }

  // Generate a human-typable 6-digit code and a URL-safe token (same secret hash).
  const code = String(crypto.randomInt(100000, 999999));
  const tokenHash = crypto.createHash("sha256").update(code).digest("hex");

  user.resetPasswordTokenHash = tokenHash;
  user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const baseUrl = config.allowedOrigins[0] || "http://localhost:3000";
  const resetUrl = `${baseUrl}/reset-password?email=${encodeURIComponent(user.email)}&code=${code}`;

  await sendEmail({
    to: user.email,
    subject: `${config.appName} password reset code`,
    text: `Your ${config.appName} password reset code is: ${code}\n\nOr open: ${resetUrl}\n\nThis code expires in 15 minutes.`,
    html: `<p>Your <strong>${config.appName}</strong> password reset code is:</p><h2 style="letter-spacing:4px">${code}</h2><p>Or <a href="${resetUrl}">reset your password here</a>. Expires in 15 minutes.</p>`,
  });

  logSecurityEvent("password_reset_requested", { userId: String(user._id) }, req);

  // In non-production without SMTP configured, include a dev preview so local users & tests aren't locked out.
  const payload = { message: genericMessage };
  if (!config.isProduction && !isSmtpConfigured()) {
    payload.devResetCode = code;
    payload.devEmail = user.email;
  }
  return res.status(200).json(payload);
};

// POST /api/auth/reset-password  { identifier | email, code | token, newPassword }
exports.resetPassword = async (req, res) => {
  const rawIdentifier = req.body?.identifier ?? req.body?.email;
  const code = req.body?.code ?? req.body?.token;
  const newPassword = req.body?.newPassword ?? req.body?.password;

  if (!isNonEmptyString(rawIdentifier) || !isNonEmptyString(code) || !isNonEmptyString(newPassword)) {
    return res.status(400).json({
      message: "Email/mobile, reset code, and new password are required.",
    });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters long." });
  }

  const trimmed = rawIdentifier.trim();
  const query = trimmed.includes("@")
    ? { email: trimmed.toLowerCase() }
    : { phone: normalizePhone(trimmed) };
  if (!query.email && !query.phone) {
    return res.status(400).json({ message: "Enter a valid email address or mobile number." });
  }

  const tokenHash = crypto.createHash("sha256").update(code.trim()).digest("hex");
  const user = await User.findOne({
    ...query,
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select("+resetPasswordTokenHash +resetPasswordExpires +password");

  if (!user) {
    logSecurityEvent("password_reset_invalid_code", { identifier: trimmed }, req);
    return res.status(400).json({ message: "Invalid or expired reset code." });
  }

  user.password = newPassword;
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  // Revoke all existing sessions so stolen tokens stop working immediately.
  const sessions = await Session.find({ user: user._id }).select("_id");
  await Session.deleteMany({ user: user._id });
  try {
    const io = getIo();
    sessions.forEach((s) => {
      io.to(`session:${s._id}`).emit("sessionRevoked", {
        sessionId: String(s._id),
        reason: "password_reset",
      });
      io.in(`session:${s._id}`).disconnectSockets(true);
    });
  } catch (_err) {
    /* socket server may not be initialized in unit tests */
  }

  logSecurityEvent("password_reset_completed", { userId: String(user._id) }, req);
  res.status(200).json({ message: "Password updated. You can now sign in with your new password." });
};
