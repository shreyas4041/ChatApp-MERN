const express = require("express");
const {
  getMessages,
  deleteMessage,
  updateMessage,
  addReaction,
  removeReaction,
} = require("../controllers/messageController");
const { protect } = require("../middleware/authMiddleware");
const router = express.Router();

router.get("/:userId", protect, getMessages);
router.route("/:messageId").delete(protect, deleteMessage).put(protect, updateMessage);
router.post("/:messageId/reaction", protect, addReaction);
router.delete("/:messageId/reaction", protect, removeReaction);

module.exports = router;
