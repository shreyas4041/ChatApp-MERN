const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  accessOrCreateConversation,
  fetchConversations,
  createGroupChat,
  getConversationMessages,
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
} = require("../controllers/conversationController");
const { avatarUpload } = require("../middleware/avatarUpload");

const router = express.Router();

router
  .route("/")
  .post(protect, accessOrCreateConversation) // Create or access a 1-on-1 conversation
  .get(protect, fetchConversations); // Fetch all conversations for the user

// Group chat routes
router.route("/group").post(protect, createGroupChat); // Create a group chat

// Group management routes
router.route("/group/:conversationId/rename").put(protect, renameGroup); // Rename a group
router.route("/group/:conversationId/add").put(protect, addToGroup); // Add a user to a group
router.route("/group/:conversationId/remove").put(protect, removeFromGroup); // Remove a user from a group
router.route("/group/:conversationId/delete").delete(protect, deleteGroup); // Delete a group

// Message-related routes
router.route("/:conversationId/messages").get(protect, getConversationMessages); // Fetch messages for a conversation
router.route("/:conversationId/mark-all-as-read").put(protect, markAllAsRead); // Mark all messages as read in a conversation
router
  .route("/messages/:messageId/mark-as-read")
  .put(protect, markMessageAsRead); // Mark a specific message as read

// Group information routes
router.route("/group/:conversationId/members").get(protect, getGroupMembers); // Get all group members
router
  .route("/group/:conversationId/avatar")
  .get(protect, getGroupAvatar) // Get group avatar
  .put(protect, avatarUpload, updateGroupAvatar); // Update group avatar
router
  .route("/group/:conversationId/name")
  .get(protect, getGroupName) // Get group name
  .put(protect, updateGroupName); // Update group name
router.route("/group/:conversationId/admin").get(protect, getGroupAdmin); // Get group admin

// Clear conversation messages
router
  .route("/:conversationId/clear")
  .delete(protect, clearConversationMessages); // Clear all messages in a conversation

// delete conversation
router.delete("/:conversationId", protect, deleteConversation);

module.exports = router;
