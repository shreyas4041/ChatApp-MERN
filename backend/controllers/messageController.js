const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { getIo } = require("../socketSetup");

exports.getMessages = async (req, res) => {
  try {
    const { userId } = req.params;
    const selfId = req.user._id;

    const messages = await Message.find({
      $or: [
        { sender: selfId, receiver: userId },
        { sender: userId, receiver: selfId },
      ],
    })
      .sort({ timestamp: 1 })
      .populate("sender", "username avatar firstName lastName")
      .populate("receiver", "username avatar firstName lastName");

    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error fetching messages" });
  }
};

exports.deleteMessage = async (req, res) => {
  const { messageId } = req.params;
  const userId = req.user._id;

  try {
    const message = await Message.findById(messageId).populate({
      path: "conversation",
      populate: { path: "members", select: "_id" },
    });

    if (!message) {
      return res.status(404).json({ message: "Message not found" });
    }

    if (message.sender.toString() !== userId.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this message" });
    }

    const conversation = message.conversation;
    if (
      !conversation.members.some(
        (member) => member._id.toString() === userId.toString()
      )
    ) {
      return res.status(403).json({
        message: "Not authorized to delete messages in this conversation",
      });
    }

    await Message.findByIdAndDelete(messageId);

    const lastMessage = await Message.findOne({
      conversation: conversation._id,
    })
      .sort({ timestamp: -1 })
      .limit(1);

    await Conversation.findByIdAndUpdate(conversation._id, {
      lastMessage: lastMessage ? lastMessage._id : null,
    });

    const io = getIo();
    conversation.members.forEach((member) => {
      io.to(member._id.toString()).emit("messageDeleted", {
        messageId,
        conversationId: conversation._id,
      });
    });

    res.status(200).json({ message: "Message deleted successfully" });
  } catch (error) {
    console.error("Error in deleteMessage:", error);
    res.status(500).json({ message: "Server error while deleting message" });
  }
};

exports.updateMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { content } = req.body;
    const userId = req.user._id;

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({ error: "Message not found" });
    }

    if (message.sender.toString() !== userId.toString()) {
      return res.status(403).json({ error: "Not authorized to edit this message" });
    }

    message.content = content;
    message.isEdited = true;
    message.editedAt = new Date();

    await message.save();

    const updatedMessage = await Message.findById(messageId)
      .populate("sender", "username avatar email")
      .populate("conversation", "members name isGroupChat");

    const io = getIo();
    if (updatedMessage.conversation) {
      io.to(updatedMessage.conversation._id.toString()).emit(
        "messageUpdated",
        updatedMessage,
      );
    }

    res.json(updatedMessage);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.addReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user._id;

    if (!emoji) {
      return res.status(400).json({ error: "Emoji is required" });
    }

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ error: "Message not found" });

    message.reactions = message.reactions.filter(
      (r) => r.user.toString() !== userId.toString(),
    );

    message.reactions.push({ user: userId, emoji });
    await message.save();

    const updatedMessage = await Message.findById(messageId)
      .populate("reactions.user", "username avatar")
      .populate("conversation", "_id");

    const io = getIo();
    if (updatedMessage.conversation) {
      io.to(updatedMessage.conversation._id.toString()).emit(
        "messageUpdated",
        updatedMessage,
      );
    }

    res.json(updatedMessage);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.removeReaction = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user._id;

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ error: "Message not found" });

    message.reactions = message.reactions.filter(
      (r) => r.user.toString() !== userId.toString(),
    );
    await message.save();

    const updatedMessage = await Message.findById(messageId)
      .populate("reactions.user", "username avatar")
      .populate("conversation", "_id");

    const io = getIo();
    if (updatedMessage.conversation) {
      io.to(updatedMessage.conversation._id.toString()).emit(
        "messageUpdated",
        updatedMessage,
      );
    }

    res.json(updatedMessage);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
