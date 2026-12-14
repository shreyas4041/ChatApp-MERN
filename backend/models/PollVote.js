const mongoose = require("mongoose");

// Who voted in an anonymous poll. Kept apart from the message so voter names are
// never part of anything sent to the chat.
const pollVoteSchema = new mongoose.Schema(
  {
    message: { type: mongoose.Schema.Types.ObjectId, ref: "Message", required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    options: [{ type: mongoose.Schema.Types.ObjectId }],
  },
  { timestamps: true },
);

pollVoteSchema.index({ message: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("PollVote", pollVoteSchema);
