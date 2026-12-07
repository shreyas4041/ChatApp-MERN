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
  updateChatPreferences,
  getSuggestedUsers,
  exportMyData,
  deleteMyAccount,
} = wrapController(userControllerModule);
const { protect } = require("../middleware/authMiddleware");
const { avatarUpload } = require("../middleware/avatarUpload");
const {
  friendRequestLimiter,
  profileUpdateLimiter,
} = require("../middleware/rateLimiters");
const router = express.Router();

router.get("/", protect, getAllUsers);
router.get("/suggestions", protect, getSuggestedUsers);
router.get("/blocked", protect, getBlockedUsers);
router.get("/me/export", protect, exportMyData);
router.delete("/me", protect, profileUpdateLimiter, deleteMyAccount);

router.put("/profile", protect, profileUpdateLimiter, avatarUpload, updateUserProfile);
router.put("/status", protect, profileUpdateLimiter, updateStatus);
router.put("/privacy", protect, profileUpdateLimiter, updatePrivacy);
router.put("/preferences", protect, profileUpdateLimiter, updateChatPreferences);

router.route("/block").post(protect, friendRequestLimiter, blockUser);
router.route("/unblock").post(protect, friendRequestLimiter, unblockUser);

module.exports = router;
