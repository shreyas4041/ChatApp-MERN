const express = require("express");
const userControllerModule = require("../controllers/userController");
const { wrapController } = require("../utils/asyncHandler");
const {
  getAllUsers,
  updateUserProfile,
  blockUser,
  unblockUser,
  updateStatus,
  getBlockedUsers,
  updatePrivacy,
} = wrapController(userControllerModule);
const { protect } = require("../middleware/authMiddleware");
const { avatarUpload } = require("../middleware/avatarUpload");
const {
  friendRequestLimiter,
  profileUpdateLimiter,
} = require("../middleware/rateLimiters");
const router = express.Router();

router.get("/", protect, getAllUsers);
router.get("/blocked", protect, getBlockedUsers);
router.put("/profile", protect, profileUpdateLimiter, avatarUpload, updateUserProfile);
router.put("/status", protect, profileUpdateLimiter, updateStatus);
router.put("/privacy", protect, profileUpdateLimiter, updatePrivacy);

router.route("/block").post(protect, friendRequestLimiter, blockUser);
router.route("/unblock").post(protect, friendRequestLimiter, unblockUser);

module.exports = router;
