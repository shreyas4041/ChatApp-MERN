const Notification = require("../models/Notification");
const PushSubscription = require("../models/PushSubscription");
const { getVapidKeys } = require("../services/pushService");
const { emitToUsers } = require("../socketSetup");
const { isValidObjectId } = require("../utils/validation");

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

  const query = { recipient: userId, isRead: false };

  if (notificationId) {
    if (!isValidObjectId(notificationId)) {
      return res.status(400).json({ message: "Invalid notification id" });
    }
    query._id = notificationId;
  }

  const result = await Notification.updateMany(query, {
    $set: { isRead: true },
  });

  emitToUsers([userId], "notificationsMarkedAsRead", {
    notificationId: notificationId || null,
    updatedCount: result.modifiedCount,
  });

  res.json({
    message: "Notifications marked as read",
    updatedCount: result.modifiedCount,
  });
};

const deleteAllNotifications = async (req, res) => {
  await Notification.deleteMany({ recipient: req.user._id });
  res.status(200).json({ message: "All notifications deleted" });
};

const deleteNotification = async (req, res) => {
  const { notificationId } = req.params;
  if (!isValidObjectId(notificationId)) {
    return res.status(400).json({ message: "Invalid notification id" });
  }
  const removed = await Notification.findOneAndDelete({ _id: notificationId, recipient: req.user._id });
  if (!removed) return res.status(404).json({ message: "Notification not found" });
  emitToUsers([req.user._id], "notificationRemoved", { notificationId });
  res.json({ notificationId });
};

const getVapidPublicKey = async (_req, res) => {
  const { publicKey } = getVapidKeys();
  res.json({ publicKey });
};

const subscribePush = async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("https://") ||
    !keys ||
    typeof keys.p256dh !== "string" ||
    typeof keys.auth !== "string"
  ) {
    return res.status(400).json({ message: "Invalid push subscription payload" });
  }

  await PushSubscription.findOneAndUpdate(
    { user: req.user._id, endpoint },
    {
      user: req.user._id,
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
      userAgent: (req.headers["user-agent"] || "").slice(0, 300),
    },
    { upsert: true, new: true },
  );

  res.status(201).json({ subscribed: true });
};

const unsubscribePush = async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (typeof endpoint === "string" && endpoint) {
    await PushSubscription.deleteOne({ user: req.user._id, endpoint });
  } else {
    await PushSubscription.deleteMany({ user: req.user._id });
  }
  res.json({ subscribed: false });
};

module.exports = {
  getNotifications,
  markAsRead,
  deleteAllNotifications,
  deleteNotification,
  getVapidPublicKey,
  subscribePush,
  unsubscribePush,
};
