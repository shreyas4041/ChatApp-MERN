const express = require("express");
const messageController = require("../controllers/messageController");
const { protect } = require("../middleware/authMiddleware");
const { messageMutationLimiter } = require("../middleware/rateLimiters");
const { wrapController } = require("../utils/asyncHandler");

const {
  deleteMessage,
  updateMessage,
  addReaction,
  removeReaction,
  searchAllMessages,
  toggleStarMessage,
  getStarredMessages,
  createPoll,
  votePoll,
  closePoll,
  getMyPollVote,
  scheduleMessage,
  listScheduledMessages,
  cancelScheduledMessage,
  getLinkPreview,
  searchGifsAndStickers,
  getThread,
  getActivity,
  createReminder,
  listReminders,
  cancelReminder,
  translateMessage,
  saveMessageTranscript,
  getMessageInfo,
} = wrapController(messageController);
const router = express.Router();

router.get("/search", protect, searchAllMessages);
router.get("/starred", protect, getStarredMessages);
router.get("/link-preview", protect, getLinkPreview);
router.get("/gifs", protect, searchGifsAndStickers);
router.get("/activity", protect, getActivity);
router.get("/reminders", protect, listReminders);
router.post("/reminders", protect, messageMutationLimiter, createReminder);
router.delete("/reminders/:reminderId", protect, messageMutationLimiter, cancelReminder);
router.post("/poll", protect, messageMutationLimiter, createPoll);
router.post("/scheduled", protect, messageMutationLimiter, scheduleMessage);
router.get("/scheduled", protect, listScheduledMessages);
router.delete("/scheduled/:scheduledId", protect, messageMutationLimiter, cancelScheduledMessage);

router
  .route("/:messageId")
  .delete(protect, messageMutationLimiter, deleteMessage)
  .put(protect, messageMutationLimiter, updateMessage);
router.get("/:messageId/thread", protect, getThread);
router.post("/:messageId/reaction", protect, messageMutationLimiter, addReaction);
router.delete("/:messageId/reaction", protect, messageMutationLimiter, removeReaction);
router.post("/:messageId/star", protect, messageMutationLimiter, toggleStarMessage);
router.post("/:messageId/poll/vote", protect, messageMutationLimiter, votePoll);
router.get("/:messageId/poll/my-vote", protect, getMyPollVote);
router.post("/:messageId/poll/close", protect, messageMutationLimiter, closePoll);
router.post("/:messageId/translate", protect, messageMutationLimiter, translateMessage);
router.put("/:messageId/transcript", protect, messageMutationLimiter, saveMessageTranscript);
router.get("/:messageId/info", protect, getMessageInfo);

module.exports = router;
