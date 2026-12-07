const Conversation = require("../models/Conversation");
const FriendRequest = require("../models/FriendRequest");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { notify } = require("../services/notificationService");
const {
  emitToUsers,
  joinUsersToConversationRoom,
} = require("../socketSetup");
const {
  MEMBER_FIELDS,
  emitConversationToMembers,
} = require("../utils/conversationService");
const { isValidObjectId } = require("../utils/validation");
const { refreshPeople } = require("../services/friendService");

exports.sendFriendRequest = async (req, res) => {
  const { receiverId } = req.body || {};
  const senderId = req.user._id;

  if (!isValidObjectId(receiverId)) {
    return res.status(400).json({ message: "A valid receiverId is required." });
  }
  if (senderId.toString() === receiverId) {
    return res
      .status(400)
      .json({ message: "You cannot send a friend request to yourself." });
  }

  const receiver = await User.findById(receiverId).select("blockedUsers");
  if (!receiver) {
    return res.status(404).json({ message: "User not found." });
  }

  const sender = await User.findById(senderId).select("friends blockedUsers username");
  if (sender.blockedUsers.includes(receiverId)) {
    return res.status(403).json({ message: "You have blocked this user." });
  }
  if (receiver.blockedUsers.includes(senderId)) {
    return res.status(403).json({ message: "This user has blocked you." });
  }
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
    if (existingRequest.sender.toString() === receiverId) {
      return res.status(400).json({
        message:
          "This user has already sent you a friend request. Accept it instead!",
      });
    }
    return res.status(400).json({
      message: "A friend request is already pending or sent by this user.",
    });
  }

  let request;
  try {
    request = await FriendRequest.create({ sender: senderId, receiver: receiverId });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return res.status(400).json({ message: "A friend request is already pending." });
  }

  await notify({
    recipient: receiverId,
    type: "friendRequest",
    content: `${sender.username} sent you a friend request.`,
    relatedEntity: request._id,
    relatedUser: senderId,
  });

  emitToUsers([receiverId], "newFriendRequest", { requestId: request._id });
  refreshPeople([senderId]); // the sender's other devices

  res.status(201).json(request);
};

exports.acceptFriendRequest = async (req, res) => {
  const { requestId } = req.params;
  const currentUserId = req.user._id;

  if (!isValidObjectId(requestId)) {
    return res.status(400).json({ message: "Invalid request id." });
  }

  const pending = await FriendRequest.findById(requestId).select("sender receiver");
  if (pending && String(pending.receiver) === String(currentUserId)) {
    const blocked = await User.exists({
      $or: [
        { _id: currentUserId, blockedUsers: pending.sender },
        { _id: pending.sender, blockedUsers: currentUserId },
      ],
    });
    if (blocked) {
      return res.status(403).json({ message: "You can't accept a request while blocked." });
    }
  }

  // Atomic status flip: two concurrent accepts can't both succeed.
  const request = await FriendRequest.findOneAndUpdate(
    { _id: requestId, receiver: currentUserId, status: "pending" },
    { status: "accepted" },
    { new: true },
  );

  if (!request) {
    const existing = await FriendRequest.findById(requestId);
    if (!existing) {
      return res.status(404).json({ message: "Request not found." });
    }
    if (existing.receiver.toString() !== currentUserId.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to accept this request." });
    }
    return res
      .status(400)
      .json({ message: "Request is not pending and cannot be accepted." });
  }

  const senderId = request.sender;

  await Promise.all([
    User.findByIdAndUpdate(currentUserId, { $addToSet: { friends: senderId } }),
    User.findByIdAndUpdate(senderId, { $addToSet: { friends: currentUserId } }),
  ]);

  // Auto-create the 1-on-1 conversation if it does not exist yet.
  let conversation = await Conversation.findOne({
    isGroupChat: false,
    members: { $all: [currentUserId, senderId], $size: 2 },
  });

  if (!conversation) {
    conversation = await Conversation.create({
      isGroupChat: false,
      members: [currentUserId, senderId],
    });
    joinUsersToConversationRoom([currentUserId, senderId], conversation._id);
    await emitConversationToMembers(conversation._id, "conversationAdded");
  }

  await notify({
    recipient: senderId,
    type: "friendRequestAccepted",
    content: `${req.user.username} accepted your friend request.`,
    relatedEntity: request._id,
    relatedUser: currentUserId,
  });

  emitToUsers([senderId], "friendRequestAccepted", { by: currentUserId });
  await Notification.updateMany(
    { recipient: currentUserId, type: "friendRequest", relatedEntity: request._id },
    { isRead: true },
  );
  refreshPeople([currentUserId, senderId]);

  res.status(200).json({ message: "Friend request accepted." });
};

exports.getPendingRequests = async (req, res) => {
  const requests = await FriendRequest.find({
    receiver: req.user._id,
    status: "pending",
  })
    .populate("sender", MEMBER_FIELDS)
    .populate("receiver", MEMBER_FIELDS);
  res.status(200).json(requests.filter((r) => r.sender));
};

// Requests I sent that are still waiting for an answer.
exports.getSentRequests = async (req, res) => {
  const requests = await FriendRequest.find({
    sender: req.user._id,
    status: "pending",
  })
    .sort({ createdAt: -1 })
    .populate("receiver", MEMBER_FIELDS);
  res.status(200).json(requests.filter((r) => r.receiver));
};

exports.declineOrCancelFriendRequest = async (req, res) => {
  const { requestId } = req.params;
  const currentUserId = req.user._id;

  if (!isValidObjectId(requestId)) {
    return res.status(400).json({ message: "Invalid request id." });
  }

  const request = await FriendRequest.findOne({
    _id: requestId,
    status: "pending",
    $or: [{ receiver: currentUserId }, { sender: currentUserId }],
  });

  if (!request) {
    return res
      .status(404)
      .json({ message: "Request not found or not actionable." });
  }

  if (request.receiver.toString() === currentUserId.toString()) {
    request.status = "declined";
    await request.save();
    await notify({
      recipient: request.sender,
      type: "friendRequestDeclined",
      content: `${req.user.username} declined your friend request.`,
      relatedEntity: request._id,
      relatedUser: currentUserId,
    });
    await Notification.updateMany(
      { recipient: currentUserId, type: "friendRequest", relatedEntity: request._id },
      { isRead: true },
    );
    refreshPeople([currentUserId, request.sender]);
    return res.status(200).json({ message: "Friend request declined." });
  }

  request.status = "cancelled";
  await request.save();
  // The other person should not keep an alert for a request that is gone.
  await Notification.deleteMany({ type: "friendRequest", relatedEntity: request._id });
  refreshPeople([currentUserId, request.receiver]);
  res.status(200).json({ message: "Friend request cancelled." });
};

// Remove a friend (both sides). Existing chats are kept.
exports.unfriend = async (req, res) => {
  const { friendId } = req.params;
  if (!isValidObjectId(friendId)) {
    return res.status(400).json({ message: "Invalid user id." });
  }
  await Promise.all([
    User.updateOne({ _id: req.user._id }, { $pull: { friends: friendId } }),
    User.updateOne({ _id: friendId }, { $pull: { friends: req.user._id } }),
  ]);
  refreshPeople([req.user._id, friendId]);
  res.status(200).json({ message: "Friend removed." });
};

exports.getFriends = async (req, res) => {
  const user = await User.findById(req.user._id).populate(
    "friends",
    MEMBER_FIELDS,
  );
  if (!user) {
    return res.status(404).json({ message: "User not found." });
  }
  res.status(200).json(user.friends);
};
