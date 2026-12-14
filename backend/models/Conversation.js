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
    notificationLevel: {
      type: String,
      enum: ["all", "mentions", "muted"],
      default: "all",
    },
    keywordAlerts: [{ type: String, trim: true, maxlength: 40 }],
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
      trim: true,
      maxlength: 40,
      default: "personal",
    },
    wallpaper: {
      type: String,
      maxlength: 40,
      default: "",
    },
    // "" means the default for this kind of chat (channels: mentions only).
    notifyLevel: { type: String, enum: ["", "all", "mentions", "off"], default: "" },
    markedUnreadFrom: { type: Date, default: null },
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
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    rules: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    isGroupChat: {
      type: Boolean,
      default: false,
    },
    // "Saved Messages": a private chat whose only member is its owner.
    isSaved: { type: Boolean, default: false },
    // A channel is a group chat with a unique name that people can browse.
    isChannel: { type: Boolean, default: false },
    visibility: { type: String, enum: ["public", "private"], default: "private" },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
    topic: { type: String, trim: true, maxlength: 200, default: "" },
    archivedAt: { type: Date, default: null },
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
    // External users who joined a workspace channel via invite link without workspace membership.
    guestMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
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
    notes: {
      type: String,
      trim: true,
      maxlength: 8000,
      default: "",
    },
    tasks: [
      {
        text: { type: String, required: true, trim: true, maxlength: 240 },
        done: { type: Boolean, default: false },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        dueAt: { type: Date, default: null },
        reminderSentAt: { type: Date, default: null },
        updatedAt: { type: Date, default: Date.now },
      },
    ],
    userSettings: [userSettingsSchema],
  },
  { timestamps: true },
);

conversationSchema.index({ members: 1, updatedAt: -1 });
// One Saved Messages chat per person.
conversationSchema.index(
  { members: 1 },
  { unique: true, partialFilterExpression: { isSaved: true } },
);
conversationSchema.index({ "tasks.dueAt": 1 }, { sparse: true });
conversationSchema.index(
  { workspace: 1, name: 1 },
  { unique: true, partialFilterExpression: { isChannel: true } },
);

module.exports = mongoose.model("Conversation", conversationSchema);
