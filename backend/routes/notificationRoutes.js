const express = require("express");
const router = express.Router();
const {
  getNotifications,
  markAsRead,
  deleteAllNotifications,
} = require("../controllers/notificationController");
const { protect } = require("../middleware/authMiddleware");

router.get("/", protect, getNotifications);

router.put("/mark-as-read/:notificationId?", protect, markAsRead);
router.delete("/delete-all", protect, deleteAllNotifications);

module.exports = router;
