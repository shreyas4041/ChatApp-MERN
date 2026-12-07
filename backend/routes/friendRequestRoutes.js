const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const friendRequestControllerModule = require("../controllers/friendRequestController");
const { wrapController } = require("../utils/asyncHandler");
const {
  sendFriendRequest,
  getPendingRequests,
  getSentRequests,
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  getFriends, // To get list of friends
  unfriend,
} = wrapController(friendRequestControllerModule);
const { friendRequestLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

router.route("/").post(protect, friendRequestLimiter, sendFriendRequest);

router.route("/pending").get(protect, getPendingRequests);
router.route("/sent").get(protect, getSentRequests);

router.route("/:requestId/accept").put(protect, friendRequestLimiter, acceptFriendRequest);
router
  .route("/:requestId/decline") // Or cancel if sender
  .put(protect, friendRequestLimiter, declineOrCancelFriendRequest);

router.route("/list").get(protect, getFriends);
router.route("/friends/:friendId").delete(protect, friendRequestLimiter, unfriend);

module.exports = router;
