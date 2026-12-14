const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const conversationControllerModule = require("../controllers/conversationController");
const { wrapController } = require("../utils/asyncHandler");
const {
  accessOrCreateConversation,
  fetchConversations,
  createGroupChat,
  getConversationMessages,
  searchConversationMessages,
  renameGroup,
  addToGroup,
  removeFromGroup,
  deleteGroup,
  markAllAsRead,
  markMessageAsRead,
  getGroupMembers,
  getGroupAvatar,
  updateGroupAvatar,
  getGroupName,
  updateGroupName,
  getGroupAdmin,
  clearConversationMessages,
  deleteConversation,
  updateConversationCategory,
  updateConversationWallpaper,
  updateGroupDetails,
  exportConversation,
  setNotifyLevel,
  markUnread,
  archiveConversation,
  pinConversation,
  muteConversation,
  saveDraft,
  setDisappearingDuration,
  togglePinMessage,
  updateGroupAdmins,
  updateGroupSettings,
  generateInviteLink,
  revokeInviteLink,
  previewInvite,
  joinByInvite,
  getSharedMedia,
  updateNotificationLevel,
  updateNotes,
  addTask,
  updateTask,
  deleteTask,
  listMyTasks,
  openSavedMessages,
} = wrapController(conversationControllerModule);
const { avatarUpload } = require("../middleware/avatarUpload");
const {
  messageMutationLimiter,
  profileUpdateLimiter,
} = require("../middleware/rateLimiters");

const router = express.Router();

router
  .route("/")
  .post(protect, profileUpdateLimiter, accessOrCreateConversation) // Create or access a 1-on-1 conversation
  .get(protect, fetchConversations); // Fetch all conversations for the user

// Fixed paths come before the /:conversationId routes.
router.post("/saved", protect, profileUpdateLimiter, openSavedMessages);
router.get("/tasks/mine", protect, listMyTasks);

// Group chat routes
router.route("/group").post(protect, profileUpdateLimiter, createGroupChat); // Create a group chat

// Group invite links (must come before /:conversationId param routes)
router.get("/invite/:inviteCode", protect, previewInvite);
router.post("/invite/:inviteCode/join", protect, profileUpdateLimiter, joinByInvite);

// Group management routes
router
  .route("/group/:conversationId/rename")
  .put(protect, profileUpdateLimiter, renameGroup); // Rename a group
router
  .route("/group/:conversationId/add")
  .put(protect, profileUpdateLimiter, addToGroup); // Add a user to a group
router
  .route("/group/:conversationId/remove")
  .put(protect, profileUpdateLimiter, removeFromGroup); // Remove a user from a group
router
  .route("/group/:conversationId/delete")
  .delete(protect, profileUpdateLimiter, deleteGroup); // Delete a group
router.put("/group/:conversationId/admins", protect, profileUpdateLimiter, updateGroupAdmins);
router.put("/group/:conversationId/settings", protect, profileUpdateLimiter, updateGroupSettings);
router
  .route("/group/:conversationId/invite-link")
  .post(protect, profileUpdateLimiter, generateInviteLink)
  .delete(protect, profileUpdateLimiter, revokeInviteLink);

// Message-related routes
router.get("/:conversationId/messages/search", protect, searchConversationMessages);
router.route("/:conversationId/messages").get(protect, getConversationMessages); // Fetch messages for a conversation
router.put("/:conversationId/messages/:messageId/pin", protect, messageMutationLimiter, togglePinMessage);
router.get("/:conversationId/media", protect, getSharedMedia); // Shared photos, files, links
router.get("/:conversationId/export", protect, exportConversation);
router
  .route("/:conversationId/mark-all-as-read")
  .put(protect, messageMutationLimiter, markAllAsRead); // Mark all messages as read in a conversation
router
  .route("/messages/:messageId/mark-as-read")
  .put(protect, messageMutationLimiter, markMessageAsRead); // Mark a specific message as read

// Group information routes
router.route("/group/:conversationId/members").get(protect, getGroupMembers); // Get all group members
router
  .route("/group/:conversationId/avatar")
  .get(protect, getGroupAvatar) // Get group avatar
  .put(protect, profileUpdateLimiter, avatarUpload, updateGroupAvatar); // Update group avatar
router
  .route("/group/:conversationId/name")
  .get(protect, getGroupName) // Get group name
  .put(protect, profileUpdateLimiter, updateGroupName); // Update group name
router.put("/group/:conversationId/details", protect, profileUpdateLimiter, updateGroupDetails);
router.route("/group/:conversationId/admin").get(protect, getGroupAdmin); // Get group admin

// Clear conversation messages
router
  .route("/:conversationId/clear")
  .delete(protect, messageMutationLimiter, clearConversationMessages); // Clear all messages in a conversation

// delete conversation
router.delete(
  "/:conversationId",
  protect,
  messageMutationLimiter,
  deleteConversation,
);

// Category & wallpaper routes
router.put("/:conversationId/category", protect, updateConversationCategory);
router.put("/:conversationId/wallpaper", protect, updateConversationWallpaper);
router.put("/:conversationId/notify-level", protect, setNotifyLevel);
router.put("/:conversationId/notification-level", protect, updateNotificationLevel);
router.put("/:conversationId/notes", protect, profileUpdateLimiter, updateNotes);
router.post("/:conversationId/tasks", protect, profileUpdateLimiter, addTask);
router.put("/:conversationId/tasks/:taskId", protect, profileUpdateLimiter, updateTask);
router.delete("/:conversationId/tasks/:taskId", protect, profileUpdateLimiter, deleteTask);
router.put("/:conversationId/mark-unread", protect, messageMutationLimiter, markUnread);

// Archive routes
router.put("/:conversationId/archive", protect, archiveConversation);

// Pin routes
router.put("/:conversationId/pin", protect, pinConversation);
router.put("/:conversationId/mute", protect, muteConversation);
router.put("/:conversationId/draft", protect, saveDraft);
router.put("/:conversationId/disappearing", protect, profileUpdateLimiter, setDisappearingDuration);

module.exports = router;
