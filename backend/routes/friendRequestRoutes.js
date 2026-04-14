const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  sendFriendRequest,
  getPendingRequests,
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  getFriends, // To get list of friends
} = require("../controllers/friendRequestController");

const router = express.Router();

router.route("/").post(protect, sendFriendRequest);

router.route("/pending").get(protect, getPendingRequests);

router.route("/:requestId/accept").put(protect, acceptFriendRequest);
router
  .route("/:requestId/decline") // Or cancel if sender
  .put(protect, declineOrCancelFriendRequest);

router.route("/list").get(protect, getFriends);

module.exports = router;
