const mongoose = require("mongoose");

// Chat written in a meeting. It stays after the meeting ends.
const meetingMessageSchema = new mongoose.Schema(
  {
    meeting: { type: mongoose.Schema.Types.ObjectId, ref: "Meeting", required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, maxlength: 1000 },
  },
  { timestamps: true },
);

meetingMessageSchema.index({ meeting: 1, createdAt: -1 });

module.exports = mongoose.model("MeetingMessage", meetingMessageSchema);
