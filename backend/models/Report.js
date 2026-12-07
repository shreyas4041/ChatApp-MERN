const mongoose = require("mongoose");

const REASONS = ["spam", "harassment", "hate", "inappropriate", "impersonation", "scam", "other"];

// A user reporting another user (optionally pointing at a message).
const reportSchema = new mongoose.Schema(
  {
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reported: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation" },
    message: { type: mongoose.Schema.Types.ObjectId, ref: "Message" },
    // Copy of the offending text: the message may be deleted afterwards.
    messageSnapshot: { type: String, maxlength: 2000 },
    reason: { type: String, enum: REASONS, required: true },
    details: { type: String, maxlength: 1000, default: "" },
    alsoBlocked: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["open", "reviewing", "resolved", "dismissed"],
      default: "open",
      index: true,
    },
    resolutionNote: { type: String, maxlength: 1000 },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    handledAt: Date,
  },
  { timestamps: true },
);

reportSchema.statics.REASONS = REASONS;

module.exports = mongoose.model("Report", reportSchema);
