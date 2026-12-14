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
    // A drop-in voice room inside a channel.
    isHuddle: { type: Boolean, default: false },
    waitingRoomEnabled: {
      type: Boolean,
      default: false,
    },
    // null = instant meeting (starts now, ends when everyone has left).
    scheduledFor: { type: Date, default: null },
    recurrence: {
      type: String,
      enum: ["none", "daily", "weekly"],
      default: "none",
    },
    status: {
      type: String,
      enum: ["scheduled", "live", "ended", "cancelled"],
      default: "scheduled",
    },
    startedAt: Date,
    endedAt: Date,
    // When something was last said in the meeting chat (null = nothing yet).
    lastChatAt: { type: Date, default: null },
    // People the host removed or turned away: they can't read the chat.
    chatRemoved: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    attendance: [
      {
        _id: false,
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        username: String,
        firstName: String,
        lastName: String,
        joinedAt: Date,
        leftAt: Date,
        durationSeconds: { type: Number, default: 0 },
      },
    ],
  },
  { timestamps: true },
);

meetingSchema.index({ host: 1, scheduledFor: -1 });
meetingSchema.index({ invitees: 1, scheduledFor: -1 });

module.exports = mongoose.model("Meeting", meetingSchema);
