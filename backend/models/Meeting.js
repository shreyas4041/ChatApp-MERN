const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema(
  {
    // Short shareable code, e.g. "kqf-mzdw-rta". Anyone who has it can join.
    code: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    host: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    invitees: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
      index: true,
    },
    callType: {
      type: String,
      enum: ["audio", "video"],
      default: "video",
    },
    waitingRoomEnabled: {
      type: Boolean,
      default: false,
    },
    // null = instant meeting (starts now, ends when everyone has left).
    scheduledFor: { type: Date, default: null },
    status: {
      type: String,
      enum: ["scheduled", "live", "ended", "cancelled"],
      default: "scheduled",
    },
    startedAt: Date,
    endedAt: Date,
  },
  { timestamps: true },
);

meetingSchema.index({ host: 1, scheduledFor: -1 });
meetingSchema.index({ invitees: 1, scheduledFor: -1 });

module.exports = mongoose.model("Meeting", meetingSchema);
