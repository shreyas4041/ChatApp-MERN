const express = require("express");
const {
  getAllUsers,
  updateUserProfile,
  blockUser,
  unblockUser,
  updateStatus,
} = require("../controllers/userController");
const { protect } = require("../middleware/authMiddleware");
const { avatarUpload } = require("../middleware/avatarUpload");
const router = express.Router();

router.get("/", protect, getAllUsers);
router.put("/profile", protect, avatarUpload, updateUserProfile);
router.put("/status", protect, updateStatus);

router.route("/block").post(protect, blockUser);
router.route("/unblock").post(protect, unblockUser);

module.exports = router;
