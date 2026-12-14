const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        "friendRequest",
        "friendRequestAccepted",
        "friendRequestDeclined",
        "conversationDeleted",
        "newMessage",
        "callMissed",
        "groupInvite",
        "groupMemberAdded",
        "groupMemberRemoved",
        "groupRenamed",
        "groupLeave",
        "groupDeleted",
        "userAddedToGroup",
        "messageReceived",
        "groupCreated",
        "meetingInvite",
        "meetingReminder",
        "meetingCancelled",
        "newDeviceLogin",
        "accountWarning",
        "mention",
        "groupCallStarted",
        "reminder",
        "taskAssigned",
        "taskDue",
        "threadReply",
        "channelInvite",
        "workspaceInvite",
      ],
    },
    content: {
      type: String,
      required: true,
    },
    relatedEntity: {
      type: mongoose.Schema.Types.ObjectId,
    },
    relatedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    isRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notification", notificationSchema);
