const mongoose = require("mongoose");

const webhookSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    // Only a hash is stored; the URL is shown once, when the hook is created.
    tokenHash: { type: String, required: true, unique: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    lastUsedAt: Date,
  },
  { timestamps: true },
);

module.exports = mongoose.model("Webhook", webhookSchema);
