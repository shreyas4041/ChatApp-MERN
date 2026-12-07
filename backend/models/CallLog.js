const mongoose = require("mongoose");

// One row per call attempt, written by the signaling server so both sides
// always see the same history, whichever device they used.
const callLogSchema = new mongoose.Schema(
  {
    caller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    callee: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    callType: { type: String, enum: ["audio", "video"], default: "audio" },
    status: {
      type: String,
      enum: [
        "ringing", // call is being placed
        "ongoing", // answered, still in progress
        "completed", // answered and ended normally
        "missed", // nobody answered / callee offline
        "rejected", // callee declined
        "cancelled", // caller hung up before it was answered
        "busy", // callee was already in a call
      ],
      default: "ringing",
    },
    startedAt: { type: Date, default: Date.now },
    answeredAt: Date,
    endedAt: Date,
    duration: { type: Number, default: 0 }, // seconds of conversation
    // False until the person who was called has looked at their call history.
    seenByCallee: { type: Boolean, default: false },
    // Users who removed this entry from THEIR history (the other side keeps it).
    hiddenFor: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true },
);

callLogSchema.index({ caller: 1, startedAt: -1 });
callLogSchema.index({ callee: 1, startedAt: -1 });

module.exports = mongoose.model("CallLog", callLogSchema);
