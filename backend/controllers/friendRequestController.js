const Conversation = require("../models/Conversation");
const FriendRequest = require("../models/FriendRequest");
const Notification = require("../models/Notification");
const User = require("../models/User");
const { getIo } = require("../socketSetup");

exports.sendFriendRequest = async (req, res) => {
  const { receiverId } = req.body;
  const senderId = req.user._id;

  if (senderId.toString() === receiverId.toString()) {
    return res
      .status(400)
      .json({ message: "You cannot send a friend request to yourself." });
  }

  try {
    const sender = await User.findById(senderId);
    if (sender.friends.includes(receiverId)) {
      return res
        .status(400)
        .json({ message: "You are already friends with this user." });
    }

    const existingRequest = await FriendRequest.findOne({
      $or: [
        { sender: senderId, receiver: receiverId, status: "pending" },
        { sender: receiverId, receiver: senderId, status: "pending" },
      ],
    });
    if (existingRequest) {
      if (existingRequest.sender.toString() === receiverId.toString()) {
        return res.status(400).json({
          message:
            "This user has already sent you a friend request. Accept it instead!",
        });
      }
      return res.status(400).json({
        message: "A friend request is already pending or sent by this user.",
      });
    }

    // Create the friend request
    const request = await FriendRequest.create({
      sender: senderId,
      receiver: receiverId,
    });

    const senderUser = await User.findById(senderId).select("username");
    // --- Create Notification for the Receiver ---
    const notificationContent = `${senderUser.username} sent you a friend request.`;
    const notification = await Notification.create({
      recipient: receiverId,
      type: "friendRequest",
      content: notificationContent,
      relatedEntity: request._id,
      relatedUser: senderId,
    });
    console.log("Created notification (friendRequest):", notification);

    // --- Emit Socket Event to the Receiver ---
    const io = getIo();
    io.to(receiverId.toString()).emit("newNotification", notification);
    console.log(
      `Emitted 'newNotification' (friendRequest) to user room: ${receiverId.toString()}`
    );

    res.status(201).json(request); // Send back the created request
  } catch (error) {
    console.error("Error in sendFriendRequest:", error);
    res.status(500).json({ message: error.message });
  }
};

exports.acceptFriendRequest = async (req, res) => {
  const { requestId } = req.params;
  const currentUserId = req.user._id;
  try {
    const request = await FriendRequest.findById(requestId).populate(
      "sender",
      "_id"
    ); // Populate sender to get their ID

    if (!request) {
      return res.status(404).json({ message: "Request not found." });
    }
    // Ensure the current user is the receiver of this request
    if (request.receiver.toString() !== currentUserId.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to accept this request." });
    }
    if (request.status !== "pending") {
      return res
        .status(400)
        .json({ message: "Request is not pending and cannot be accepted." });
    }

    request.status = "accepted";
    await request.save();

    const senderId = request.sender._id;

    // Add to each other's friend lists
    await User.findByIdAndUpdate(currentUserId, {
      $addToSet: { friends: senderId },
    });
    await User.findByIdAndUpdate(senderId, {
      $addToSet: { friends: currentUserId },
    });

    // --- START: Auto-create 1-on-1 conversation ---
    let conversation = await Conversation.findOne({
      isGroupChat: false,
      $and: [
        { members: { $elemMatch: { $eq: currentUserId } } },
        { members: { $elemMatch: { $eq: senderId } } },
      ],
    });

    if (!conversation) {
      const newConversationData = {
        isGroupChat: false,
        members: [currentUserId, senderId],
      };
      const createdConversation = await Conversation.create(
        newConversationData
      );
    } else {
      console.log("1-on-1 conversation already exists:", conversation._id);
    }

    const notificationContent = `${req.user.username} accepted your friend request.`;
    const notification = await Notification.create({
      recipient: senderId, // Notify the user who sent the request
      type: "friendRequestAccepted",
      content: notificationContent,
      relatedEntity: request._id,
      relatedUser: currentUserId,
    });

    const io = getIo();
    io.to(senderId.toString()).emit("newNotification", notification);

    res.status(200).json({ message: "Friend request accepted." });
  } catch (error) {
    console.error("Error accepting friend request:", error);
    res.status(500).json({ message: "Server Error: " + error.message });
  }
};

exports.getPendingRequests = async (req, res) => {
  const userId = req.user._id;
  try {
    const requests = await FriendRequest.find({
      receiver: userId,
      status: "pending",
    })
      .populate("sender", "-password")
      .populate("receiver", "-password");
    res.status(200).json(requests);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.declineOrCancelFriendRequest = async (req, res) => {
  const { requestId } = req.params;
  const currentUserId = req.user._id;
  try {
    const request = await FriendRequest.findById(requestId);
    if (
      !request ||
      (request.receiver.toString() !== currentUserId.toString() &&
        request.sender.toString() !== currentUserId.toString())
    ) {
      return res
        .status(404)
        .json({ message: "Request not found or not actionable." });
    }

    const io = getIo();
    let notificationContent;
    let recipientId;
    let notificationType;

    // If the current user is the receiver, decline the request
    if (request.receiver.toString() === currentUserId.toString()) {
      request.status = "declined";
      notificationContent = `${req.user.username} declined your friend request.`;
      recipientId = request.sender._id;
      notificationType = "friendRequestDeclined";
    } else {
      // If the current user is the sender, cancel the request
      request.status = "cancelled";
    }
    await request.save();

    if (recipientId && notificationType) {
      const notification = await Notification.create({
        recipient: recipientId,
        type: notificationType,
        content: notificationContent,
        relatedEntity: request._id,
        relatedUser: currentUserId, // User who declined/cancelled
      });

      io.to(recipientId.toString()).emit("newNotification", notification);
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getFriends = async (req, res) => {
  const userId = req.user._id;
  try {
    const user = await User.findById(userId).populate("friends", "-password");
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }
    res.status(200).json(user.friends);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
