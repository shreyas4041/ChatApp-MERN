const mongoose = require("mongoose");
const { isValidReaction } = require("../utils/emoji");

const messageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    content: {
      type: String,
      trim: true,
      maxlength: 5000,
    },
    type: {
      type: String,
      enum: [
        "text",
        "image",
        "video",
        "audio",
        "file",
        "html",
        "gif",
        "sticker",
        "poll",
        "location",
        "contact",
      ],
      default: "text",
    },
    fileUrl: String,
    fileName: String,
    fileSize: Number,
    mimeType: String,
    transcript: {
      type: String,
      trim: true,
      maxlength: 20000,
      default: "",
    },
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    // Set on thread replies only. Replies stay out of the main message list.
    threadRoot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
    replyCount: { type: Number, default: 0 },
    lastReplyAt: Date,
    threadParticipants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // Set when the message was posted by an incoming webhook.
    botName: { type: String, maxlength: 50 },
    mentions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    starredBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    deletedFor: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    linkPreview: {
      url: String,
      title: String,
      description: String,
      image: String,
      siteName: String,
    },
    poll: {
      question: { type: String, maxlength: 300 },
      allowMultiple: { type: Boolean, default: false },
      closed: { type: Boolean, default: false },
      // Anonymous polls only publish a count; voters live in PollVote.
      anonymous: { type: Boolean, default: false },
      closesAt: { type: Date, default: null },
      options: [
        {
          text: { type: String, maxlength: 120 },
          votes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
          voteCount: { type: Number, default: 0 },
        },
      ],
    },
    location: {
      lat: Number,
      lng: Number,
      label: { type: String, maxlength: 200 },
    },
    sharedContact: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      username: String,
      firstName: String,
      lastName: String,
      avatar: String,
      phone: String,
      email: String,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    isForwarded: {
      type: Boolean,
      default: false,
    },
    originalSender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
    },
    reactions: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        emoji: {
          type: String,
          validate: [isValidReaction, "Invalid reaction"],
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    timestamp: {
      type: Date,
      default: Date.now,
    },
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    readReceipts: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        readAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, timestamp: -1 });
messageSchema.index({ threadRoot: 1, timestamp: 1 });
messageSchema.index({ mentions: 1, timestamp: -1 });
messageSchema.index({ "poll.closesAt": 1 }, { sparse: true });
messageSchema.index({ content: "text", fileName: "text" });

module.exports = mongoose.model("Message", messageSchema);
