const mongoose = require("mongoose");

const scheduledMessageSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    content: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: "",
    },
    type: {
      type: String,
      enum: ["text", "gif", "sticker", "location", "contact"],
      default: "text",
    },
    fileUrl: String,
    fileName: String,
    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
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
    scheduledFor: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "sent", "cancelled", "failed"],
      default: "pending",
      index: true,
    },
    sentMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    error: String,
  },
  { timestamps: true },
);

scheduledMessageSchema.index({ status: 1, scheduledFor: 1 });

module.exports = mongoose.model("ScheduledMessage", scheduledMessageSchema);
