// backend/controllers/notificationController.js
const Notification = require("../models/Notification");
const { getIo } = require("../socketSetup");

const getNotifications = async (req, res) => {
  const notifications = await Notification.find({ recipient: req.user._id })
    .populate("relatedUser", "username avatar firstName lastName")
    .sort({ createdAt: -1 })
    .limit(50);
  res.json(notifications);
};

const markAsRead = async (req, res) => {
  const { notificationId } = req.params;
  const userId = req.user._id;

  let query = { recipient: userId, isRead: false };

  if (notificationId) {
    query._id = notificationId;
  }

  const result = await Notification.updateMany(query, {
    $set: { isRead: true },
  });

  // Emit socket event to update other clients
  const io = getIo();
  io.to(userId.toString()).emit("notificationsMarkedAsRead", {
    notificationId: notificationId || null,
    updatedCount: result.modifiedCount,
  });

  res.json({
    message: "Notifications marked as read",
    updatedCount: result.modifiedCount,
  });
};
const deleteAllNotifications = async (req, res) => {
  const userId = req.user._id;

  try {
    await Notification.deleteMany({ recipient: userId });
    res.status(200).json({ message: "All notifications deleted" });
  } catch (error) {
    console.error("Error deleting notifications:", error);
    res.status(500).json({ message: "Server Error: " + error.message });
  }
};

module.exports = {
  getNotifications,
  markAsRead,
  deleteAllNotifications,
};
