const Conversation = require("../models/Conversation");
const User = require("../models/User");
const Message = require("../models/Message"); // Needed for getConversationMessages
const { default: mongoose } = require("mongoose");
const Notification = require("../models/Notification");
const { getIo } = require("../socketSetup");

exports.accessOrCreateConversation = async (req, res) => {
  const { userId } = req.body;
  if (!userId) {
    return res
      .status(400)
      .json({ message: "UserId param not sent with request" });
  }

  try {
    // Check if either user has blocked the other
    const currentUser = await User.findById(req.user._id);
    const otherUser = await User.findById(userId);

    if (!otherUser) {
      return res.status(404).json({ message: "User not found" });
    }

    if (currentUser.blockedUsers.includes(userId)) {
      return res.status(403).json({ message: "You have blocked this user" });
    }
    if (otherUser.blockedUsers.includes(req.user._id)) {
      return res.status(403).json({ message: "This user has blocked you" });
    }

    let conversation = await Conversation.findOne({
      isGroupChat: false,
      $and: [
        { members: { $elemMatch: { $eq: req.user._id } } },
        { members: { $elemMatch: { $eq: userId } } },
      ],
    })
      .populate("members", "-password")
      .populate("lastMessage");

    if (conversation && conversation.lastMessage) {
      conversation = await Conversation.populate(conversation, {
        path: "lastMessage.sender",
        select: "username avatar email",
      });
    }

    if (conversation) {
      res.status(200).json(conversation);
    } else {
      const newConversationData = {
        isGroupChat: false,
        members: [req.user._id, userId],
      };
      const createdConversation = await Conversation.create(
        newConversationData
      );
      const fullConversation = await Conversation.findOne({
        _id: createdConversation._id,
      }).populate("members", "-password");
      res.status(201).json(fullConversation);
    }
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Fetch all conversations for a user
exports.fetchConversations = async (req, res) => {
  try {
    let conversations = await Conversation.find({
      members: { $elemMatch: { $eq: req.user._id } },
    })
      .select(
        "name members admin lastMessage updatedAt isGroupChat groupAvatar"
      )
      .populate("members", "username avatar email firstName lastName")
      .populate("admin", "username avatar email firstName lastName")
      .populate("lastMessage")
      .sort({ updatedAt: -1 });

    if (conversations.some((conv) => conv.lastMessage)) {
      conversations = await User.populate(conversations, {
        path: "lastMessage.sender",
        select: "username avatar email firstName lastName",
      });
    }
    const conversationsWithUnread = await Promise.all(
      conversations.map(async (conv) => {
        const unreadCount = await Message.countDocuments({
          conversation: conv._id,
          readBy: { $ne: req.user._id },
        });
        return {
          ...conv.toObject(),
          unreadCount,
        };
      })
    );

    res.status(200).json(conversationsWithUnread);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Create Group Chat
exports.createGroupChat = async (req, res) => {
  if (!req.body.members || !req.body.name) {
    return res
      .status(400)
      .json({ message: "Please fill all the fields (name, members)" });
  }

  let members = [...new Set(req.body.members)]; // Remove duplicates
  if (!members.includes(req.user._id)) {
    members.push(req.user._id); // Add creator to members list
  }

  if (members.length < 2) {
    return res.status(400).json({
      message:
        "More than 1 user is required to form a group chat (including yourself)",
    });
  }

  try {
    const groupChat = await Conversation.create({
      name: req.body.name,
      members: members,
      isGroupChat: true,
      admin: req.user._id,
      groupAvatar: req.body.groupAvatar || null,
    });

    const fullGroupChat = await Conversation.findOne({ _id: groupChat._id })
      .populate("members", "-password")
      .populate("admin", "-password");

    const io = getIo();

    // Emit socket event to all members
    fullGroupChat.members.forEach((member) => {
      io.to(member._id.toString()).emit("groupCreated", fullGroupChat);
    });

    // Create Notifications for new members (excluding the creator/admin)
    const creatorUsername = fullGroupChat.admin.username;
    const newMembers = fullGroupChat.members.filter(
      (member) => member._id.toString() !== req.user._id.toString()
    );

    for (const member of newMembers) {
      const notificationContent = `You were added to the group "${fullGroupChat.name}" by ${creatorUsername}.`;
      const notification = await Notification.create({
        recipient: member._id,
        type: "groupMemberAdded",
        content: notificationContent,
        relatedEntity: fullGroupChat._id,
        relatedUser: req.user._id,
      });

      io.to(member._id.toString()).emit("newNotification", notification);
    }

    res.status(201).json(fullGroupChat);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Get Messages for a specific conversation
exports.getConversationMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const limit = parseInt(req.query.limit) || 20;
    const beforeTimestamp = req.query.before;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const query = {
      conversation: new mongoose.Types.ObjectId(conversationId),
    };

    if (beforeTimestamp) {
      const dateBefore = new Date(beforeTimestamp);
      if (isNaN(dateBefore.getTime())) {
        return res
          .status(400)
          .json({ message: "Invalid 'before' timestamp format." });
      }
      query.timestamp = { $lt: dateBefore };
    }

    const messages = await Message.find(query)
      .populate("sender", "username avatar email firstName lastName")
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    res.json(messages.reverse());
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ message: "Server Error fetching messages for conversation" });
  }
};
// Rename Group
exports.renameGroup = async (req, res) => {
  const { conversationId } = req.params;
  const { name } = req.body;
  const userId = req.user._id;

  try {
    const conversation = await Conversation.findById(conversationId)
      .populate("members", "_id username")
      .populate("admin", "_id username");

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    // Check if the user is the admin of the group
    const isAdmin = conversation.admin._id.toString() === userId.toString();
    if (!isAdmin) {
      return res
        .status(403)
        .json({ message: "Only the group admin can rename the group." });
    }

    const oldName = conversation.name;
    const newName = name?.trim();

    if (!newName || newName === oldName) {
      return res
        .status(400)
        .json({ message: "Invalid new name or no change." });
    }

    // Optional: Add additional name validation (e.g., length)
    if (newName.length > 50) {
      return res
        .status(400)
        .json({ message: "Group name cannot exceed 50 characters." });
    }

    conversation.name = newName;
    await conversation.save();

    const io = getIo();

    const notificationContent = `Group "${oldName}" was renamed to "${newName}" by ${req.user.username}.`;
    for (const member of conversation.members) {
      const notification = await Notification.create({
        recipient: member._id,
        type: "groupRenamed", // This should now work
        content: notificationContent,
        relatedEntity: conversation._id,
        relatedUser: userId,
      });
      io.to(member._id.toString()).emit("newNotification", notification);
    }

    const updatedConversation = await Conversation.findById(conversationId)
      .populate("members", "-password")
      .populate("admin", "-password");

    // Emit socket event to update all clients
    updatedConversation.members.forEach((member) => {
      io.to(member._id.toString()).emit(
        "groupDetailsUpdated",
        updatedConversation
      );
    });

    res.status(200).json(updatedConversation);
  } catch (error) {
    console.error("Error in renameGroup:", error);
    res.status(400).json({ message: error.message });
  }
};
// Add User to Group
exports.addToGroup = async (req, res) => {
  const { conversationId } = req.params;
  const { userId: userIdToAdd } = req.body;

  if (
    !mongoose.Types.ObjectId.isValid(conversationId) ||
    !mongoose.Types.ObjectId.isValid(userIdToAdd)
  ) {
    return res.status(400).json({ message: "Invalid conversation or user ID" });
  }

  try {
    const conversation = await Conversation.findById(conversationId)
      .populate("members", "_id username")
      .populate("admin", "_id username");

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const userToAdd = await User.findById(userIdToAdd);
    if (!userToAdd) {
      return res.status(404).json({ message: "User not found" });
    }

    // Rest of the logic...
  } catch (error) {
    console.error("Error in addToGroup:", error);
    res.status(400).json({ message: error.message });
  }
};
// Remove User from Group (Handles both admin removal and user leaving)
exports.removeFromGroup = async (req, res) => {
  const { conversationId } = req.params;
  const { userId: userIdToRemove } = req.body;

  try {
    const conversation = await Conversation.findById(conversationId)
      .populate("members", "_id username")
      .populate("admin", "_id username");

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }
    const isMember = conversation.members.some(
      (member) => member._id.toString() === userIdToRemove.toString()
    );
    if (!isMember) {
      return res
        .status(400)
        .json({ message: "User is not a member of this group." });
    }

    const isAdmin =
      conversation.admin._id.toString() === req.user._id.toString();
    const isRemovingSelf =
      userIdToRemove.toString() === req.user._id.toString();

    if (!isAdmin && !isRemovingSelf) {
      return res
        .status(403)
        .json({ message: "Not authorized to remove this member." });
    }

    // Find the user object of the user being removed/leaving *before* removal
    const removedUser = conversation.members.find(
      (member) => member._id.toString() === userIdToRemove.toString()
    );
    if (!removedUser) {
      // Should not happen if isMember is true, but good safeguard
      console.warn(
        "Removed user not found in conversation members during removeFromGroup."
      );
      // Proceed with removal but notification might be less specific
    }

    conversation.members.pull(userIdToRemove);
    await conversation.save();

    const io = getIo();

    // --- Create Notifications ---
    let notificationContent;
    let notificationType;
    let recipientIds = conversation.members.map((m) => m._id.toString()); // Remaining members are recipients

    if (isRemovingSelf) {
      // User is leaving the group
      notificationContent = `${
        removedUser?.username || "A member"
      } left the group "${conversation.name}".`;
      notificationType = "groupLeave";
      // Recipients are the remaining members
    } else {
      // Admin is removing another user
      const adminUser = await User.findById(req.user._id).select("username");
      notificationContent = `${
        removedUser?.username || "A member"
      } was removed from the group "${conversation.name}" by ${
        adminUser.username
      }.`;
      notificationType = "groupMemberRemoved";
      // Recipients are the removed user AND the remaining members
      recipientIds.push(userIdToRemove.toString()); // Add the removed user to recipients list for the notification
    }

    for (const recipientId of recipientIds) {
      const notification = await Notification.create({
        recipient: recipientId,
        type: notificationType,
        content: notificationContent,
        relatedEntity: conversation._id,
        relatedUser: req.user._id, // The user who performed the action (admin or the user who left)
      });
      console.log(`Created notification (${notificationType}):`, notification);
      io.to(recipientId).emit("newNotification", notification); // Emit to recipient's room
      console.log(
        `Emitted 'newNotification' (${notificationType}) to user room: ${recipientId}`
      );
    }

    // Re-fetch the updated conversation fully populated
    const updatedConversation = await Conversation.findById(conversationId)
      .populate("members", "-password")
      .populate("admin", "-password");

    res.status(200).json(updatedConversation);
  } catch (error) {
    console.error("Error in removeFromGroup:", error);
    res.status(400).json({ message: error.message });
  }
};

// Delete Group
exports.deleteGroup = async (req, res) => {
  const { conversationId } = req.params;
  const userId = req.user._id;
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const conversation = await Conversation.findById(conversationId)
      .populate("members", "_id username")
      .populate("admin", "_id username")
      .session(session);

    if (!conversation) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ message: "Conversation not found" });
    }

    const isAdmin = conversation.admin._id.toString() === userId.toString();
    if (!isAdmin) {
      await session.abortTransaction();
      session.endSession();
      return res
        .status(403)
        .json({ message: "Only the group admin can delete the group." });
    }

    const memberIds = conversation.members.map((member) =>
      member._id.toString()
    );
    const groupName = conversation.name;
    const adminUsername = conversation.admin.username;

    await Message.deleteMany({ conversation: conversationId }, { session });
    await Conversation.findByIdAndDelete(conversationId, { session });

    const io = getIo();
    const notificationContent = `Group "${groupName}" was deleted by ${adminUsername}.`;
    const notificationType = "groupDeleted";

    for (const memberId of memberIds) {
      const notification = await Notification.create(
        [
          {
            recipient: memberId,
            type: notificationType,
            content: notificationContent,
            relatedEntity: conversationId,
            relatedUser: userId,
          },
        ],
        { session }
      );
      io.to(memberId).emit("newNotification", notification[0]);
    }

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({ message: "Group deleted successfully" });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error("Error in deleteGroup:", error);
    res.status(400).json({ message: error.message });
  }
};

// Mark all messages in a conversation as read
exports.markAllAsRead = async (req, res) => {
  const { conversationId } = req.params;
  const userId = req.user._id;

  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    // Verify user is part of the conversation
    if (!conversation.members.includes(userId)) {
      return res.status(403).json({
        message: "Not authorized to mark messages as read in this conversation",
      });
    }

    // Update all messages in the conversation to include the user in readBy
    await Message.updateMany(
      { conversation: conversationId, readBy: { $ne: userId } },
      { $addToSet: { readBy: userId } }
    );

    // Optionally update the lastMessage if needed, though the frontend handles this via Redux
    if (conversation.lastMessage) {
      const lastMessage = await Message.findById(conversation.lastMessage);
      if (lastMessage && !lastMessage.readBy.includes(userId)) {
        lastMessage.readBy.push(userId);
        await lastMessage.save();
      }
    }

    // Emit socket event to notify other users in the conversation
    const io = req.app.get("io");
    if (io) {
      conversation.members.forEach((memberId) => {
        if (memberId.toString() !== userId.toString()) {
          io.to(memberId.toString()).emit("conversationRead", {
            conversationId,
            userId,
          });
        }
      });
    }

    res.status(200).json({ message: "Messages marked as read" });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
// Mark a specific message as read
exports.markMessageAsRead = async (req, res) => {
  const { messageId } = req.params;
  const userId = req.user._id;

  try {
    const updatedMessage = await Message.findByIdAndUpdate(
      messageId,
      { $addToSet: { readBy: userId } },
      { new: true }
    );

    if (!updatedMessage) {
      return res.status(404).json({ message: "Message not found" });
    }

    res.status(200).json(updatedMessage);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// Get all group members
exports.getGroupMembers = async (req, res) => {
  const { conversationId } = req.params;

  try {
    const conversation = await Conversation.findById(conversationId)
      .populate("members", "-password")
      .populate("admin", "-password");

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json(conversation.members);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
// Get group avatar
exports.getGroupAvatar = async (req, res) => {
  const { conversationId } = req.params;

  try {
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json({ groupAvatar: conversation.groupAvatar });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
// Update group avatar
exports.updateGroupAvatar = async (req, res) => {
  const { conversationId } = req.params;
  const { groupAvatar } = req.body;

  try {
    const updatedConversation = await Conversation.findByIdAndUpdate(
      conversationId,
      { groupAvatar },
      { new: true }
    )
      .populate("members", "-password")
      .populate("admin", "-password");

    if (!updatedConversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json(updatedConversation);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
// Get group name
exports.getGroupName = async (req, res) => {
  const { conversationId } = req.params;

  try {
    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json({ name: conversation.name });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
// Update group name
exports.updateGroupName = async (req, res) => {
  const { conversationId } = req.params;
  const { name } = req.body;

  try {
    const updatedConversation = await Conversation.findByIdAndUpdate(
      conversationId,
      { name },
      { new: true }
    )
      .populate("members", "-password")
      .populate("admin", "-password");

    if (!updatedConversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json(updatedConversation);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
// Get group admin
exports.getGroupAdmin = async (req, res) => {
  const { conversationId } = req.params;

  try {
    const conversation = await Conversation.findById(conversationId)
      .populate("admin", "-password")
      .populate("members", "-password");

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json(conversation.admin);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.clearConversationMessages = async (req, res) => {
  const { conversationId } = req.params;
  const userId = req.user._id;

  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    if (!conversation.members.includes(userId)) {
      return res
        .status(403)
        .json({ message: "Not authorized to clear this conversation" });
    }

    await Message.deleteMany({ conversation: conversationId });

    await Conversation.findByIdAndUpdate(conversationId, { lastMessage: null });

    const io = getIo();
    io.to(conversationId).emit("conversationCleared", { conversationId });

    res
      .status(200)
      .json({ message: "Conversation messages cleared successfully" });
  } catch (error) {
    console.error("Error in clearConversationMessages:", error);
    res.status(400).json({ message: error.message });
  }
};
exports.deleteConversation = async (req, res) => {
  const { conversationId } = req.params;
  const userId = req.user._id;

  try {
    // Validate conversationId
    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const conversation = await Conversation.findById(conversationId)
      .populate("members", "_id username")
      .populate("admin", "_id username");

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    if (
      !conversation.members.some(
        (member) => member._id.toString() === userId.toString()
      )
    ) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this conversation" });
    }

    if (conversation.isGroupChat) {
      const isAdmin = conversation.admin._id.toString() === userId.toString();
      if (!isAdmin) {
        return res
          .status(403)
          .json({ message: "Only the group admin can delete the group." });
      }
    }

    const memberIds = conversation.members.map((member) =>
      member._id.toString()
    );
    const conversationName = conversation.name || "Chat";
    const user = await User.findById(userId).select("username");

    await Message.deleteMany({ conversation: conversationId });
    await Conversation.findByIdAndDelete(conversationId);

    const io = getIo();
    const notificationContent = `${conversationName} was deleted by ${user.username}.`;
    const notificationType = conversation.isGroupChat
      ? "groupDeleted"
      : "conversationDeleted";

    try {
      const notifications = await Notification.insertMany(
        memberIds.map((memberId) => ({
          recipient: memberId,
          type: notificationType,
          content: notificationContent,
          relatedEntity: conversationId,
          relatedUser: userId,
        }))
      );

      notifications.forEach((notification, index) => {
        const memberId = memberIds[index];
        try {
          io.to(memberId).emit("newNotification", notification);
          io.to(memberId).emit("conversationDeleted", { conversationId });
        } catch (socketError) {
          console.error(`Error emitting to member ${memberId}:`, socketError);
        }
      });
    } catch (notificationError) {
      console.error("Failed to create notifications:", notificationError);
      // Optionally, you can decide to proceed or fail the request
      // For now, we'll log the error but continue, since the conversation is already deleted
    }

    res.status(200).json({ message: "Conversation deleted successfully" });
  } catch (error) {
    console.error("Error in deleteConversation:", error);
    res
      .status(500)
      .json({ message: "Server error while deleting conversation" });
  }
};
