const mongoose = require("mongoose");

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
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    },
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
      options: [
        {
          text: { type: String, maxlength: 120 },
          votes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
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
          enum: ["❤️", "😂", "😮", "😢", "👍", "👎"],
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
messageSchema.index({ content: "text", fileName: "text" });

module.exports = mongoose.model("Message", messageSchema);
