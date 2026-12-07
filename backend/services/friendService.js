const FriendRequest = require("../models/FriendRequest");
const Notification = require("../models/Notification");
const { emitToUsers } = require("../socketSetup");

// Tells these users' open apps to reload friends and friend requests.
const refreshPeople = (userIds) =>
  emitToUsers(userIds.map(String), "friendsUpdated", {});

// Used when one person blocks the other: pending requests no longer make sense.
const cancelRequestsBetween = async (a, b) => {
  const pending = await FriendRequest.find({
    status: "pending",
    $or: [
      { sender: a, receiver: b },
      { sender: b, receiver: a },
    ],
  }).select("_id");
  if (pending.length === 0) return;
  const ids = pending.map((r) => r._id);
  // Delete rather than re-label: a pair may block each other repeatedly.
  await FriendRequest.deleteMany({ _id: { $in: ids } });
  await Notification.deleteMany({ type: "friendRequest", relatedEntity: { $in: ids } });
};

module.exports = { refreshPeople, cancelRequestsBetween };
