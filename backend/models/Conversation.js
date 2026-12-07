const mongoose = require("mongoose");

// Pin / archive / category are personal preferences, so they are stored per
// member instead of on the shared conversation document.
const userSettingsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isPinned: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    isMuted: { type: Boolean, default: false },
    mutedUntil: { type: Date, default: null },
    draft: { type: String, maxlength: 5000, default: "" },
    draftReplyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    unreadClearedAt: { type: Date, default: null },
    isHidden: { type: Boolean, default: false },
    clearedBefore: { type: Date, default: null },
    category: {
      type: String,
      enum: ["personal", "work", "news", "friends"],
      default: "personal",
    },
  },
  { _id: false },
);

const conversationSchema = new mongoose.Schema(
  {
    name: {
      // Group name
      type: String,
      trim: true,
      maxlength: 50,
    },
    isGroupChat: {
      type: Boolean,
      default: false,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    admin: {
      // Primary group admin (kept for backward compatibility)
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    admins: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    onlyAdminsCanPost: {
      type: Boolean,
      default: false,
    },
    inviteCode: {
      type: String,
      index: { unique: true, sparse: true },
    },
    inviteCodeCreatedAt: {
      type: Date,
    },
    disappearingDuration: {
      // Seconds before new messages expire; 0 = off
      type: Number,
      default: 0,
      min: 0,
    },
    pinnedMessages: [
      {
        message: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Message",
        },
        pinnedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        pinnedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    groupAvatar: {
      type: String, // URL or path to group avatar
    },
    userSettings: [userSettingsSchema],
  },
  { timestamps: true },
);

conversationSchema.index({ members: 1, updatedAt: -1 });

module.exports = mongoose.model("Conversation", conversationSchema);
