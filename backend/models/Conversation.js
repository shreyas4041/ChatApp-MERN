const mongoose = require("mongoose");

const conversationSchema = new mongoose.Schema(
  {
    name: {
      // Group name
      type: String,
      trim: true,
    },
    isGroupChat: {
      type: Boolean,
      default: false,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    admin: {
      // For group chats
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    lastMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },
    groupAvatar: {
      type: String, // URL or path to group avatar
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Conversation", conversationSchema);
