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
    direction: {
      type: String,
      enum: ["incoming", "outgoing"],
      default: "incoming",
    },
    // Incoming webhooks authenticate via a secret URL token hash.
    tokenHash: { type: String, unique: true, sparse: true },
    // Outgoing webhooks POST JSON events to targetUrl signed with secret.
    targetUrl: { type: String, trim: true, maxlength: 500 },
    secret: { type: String, select: false },
    events: [{ type: String }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    lastUsedAt: Date,
  },
  { timestamps: true },
);

module.exports = mongoose.model("Webhook", webhookSchema);
