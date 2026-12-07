const express = require("express");
const router = express.Router();
const notificationControllerModule = require("../controllers/notificationController");
const { wrapController } = require("../utils/asyncHandler");
const {
  getNotifications,
  markAsRead,
  deleteAllNotifications,
  deleteNotification,
  getVapidPublicKey,
  subscribePush,
  unsubscribePush,
} = wrapController(notificationControllerModule);
const { protect } = require("../middleware/authMiddleware");

router.get("/", protect, getNotifications);
router.get("/vapid-public-key", protect, getVapidPublicKey);
router.post("/push-subscribe", protect, subscribePush);
router.delete("/push-subscribe", protect, unsubscribePush);

router.put("/mark-as-read/:notificationId?", protect, markAsRead);
router.delete("/delete-all", protect, deleteAllNotifications);
router.delete("/:notificationId", protect, deleteNotification);

module.exports = router;
