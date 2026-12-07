const mongoose = require("mongoose");

// One row per call / meeting leg, sent by the browser when it ends.
const callQualitySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    kind: { type: String, enum: ["call", "meeting"], required: true },
    refId: String, // meeting code or call log id
    durationSec: Number,
    avgRttMs: Number,
    maxRttMs: Number,
    packetLossPct: Number,
    jitterMs: Number,
    outgoingKbps: Number,
    incomingKbps: Number,
    candidateType: String, // host | srflx | relay (relay = went through TURN)
    connectionFailed: { type: Boolean, default: false },
    participants: Number,
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);

callQualitySchema.index({ createdAt: -1 });
callQualitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

module.exports = mongoose.model("CallQualityReport", callQualitySchema);
