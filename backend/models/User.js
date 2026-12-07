const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const validator = require("validator");

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, "Please provide your first name"],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, "Please provide your last name"],
      trim: true,
    },
    gender: {
      type: String,
      trim: true,
    },
    username: {
      type: String,
      required: [true, "Please provide a username"],
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Please provide an email"],
      unique: true,
      lowercase: true,
      validate: [validator.isEmail, "Please provide a valid email"],
    },
    // Optional mobile number (normalized, with country code). Can be used to log in.
    phone: {
      type: String,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Please provide a password"],
      minlength: 6,
      select: false,
    },
    // "admin" can open the admin site (set via ADMIN_EMAILS or by another admin).
    role: { type: String, enum: ["user", "admin"], default: "user", index: true },
    accountStatus: {
      type: String,
      enum: ["active", "suspended", "banned"],
      default: "active",
      index: true,
    },
    suspendedUntil: Date, // null while suspended = until an admin lifts it
    banReason: { type: String, maxlength: 500 },
    // Set when the person deletes their own account (the record is anonymised).
    deletedAt: Date,
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    privacy: {
      showOnlineStatus: {
        type: String,
        enum: ["everyone", "friends", "nobody"],
        default: "everyone",
      },
      showLastSeen: {
        type: String,
        enum: ["everyone", "friends", "nobody"],
        default: "everyone",
      },
      sendReadReceipts: {
        type: Boolean,
        default: true,
      },
      dnd: {
        enabled: { type: Boolean, default: false },
        start: { type: String, default: "22:00" },
        end: { type: String, default: "07:00" },
        // Date.getTimezoneOffset() of the browser that saved these hours.
        tzOffset: { type: Number, default: 0 },
      },
    },
    chatFolders: [
      {
        _id: false,
        id: { type: String, required: true, maxlength: 40 },
        name: { type: String, required: true, trim: true, maxlength: 30 },
      },
    ],
    chatWallpaper: {
      type: String,
      default: "default",
      maxlength: 40,
    },
    lastLoginAt: Date,
    lastLoginIp: String,
    // Hashes of "browser|OS" seen before: a new one triggers a login alert.
    knownDevices: [String],
    avatar: {
      type: String,
      default: "/uploads/default.jpg",
    },
    online: {
      type: Boolean,
      default: false,
    },
    friends: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    lastSeen: {
      type: Date,
    },
    blockedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    status: {
      text: {
        type: String,
        default: "",
        maxlength: 100,
      },
      emoji: {
        type: String,
        default: "",
      },
      updatedAt: {
        type: Date,
        default: Date.now,
      },
    },
  },
  { timestamps: true }
);

userSchema.index({ username: "text" });
// Unique only when a phone is set (many users may have no phone at all).
userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string" } } },
);

// Password hashing middleware
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Method to compare passwords
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
