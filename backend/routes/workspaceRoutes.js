const express = require("express");
const controller = require("../controllers/workspaceController");
const { wrapController } = require("../utils/asyncHandler");
const { protect } = require("../middleware/authMiddleware");
const { messageMutationLimiter } = require("../middleware/rateLimiters");

const c = wrapController(controller);
const router = express.Router();
const change = [protect, messageMutationLimiter];

router.route("/").get(protect, c.listWorkspaces).post(change, c.createWorkspace);
router.post("/join", change, c.joinWorkspace);
router
  .route("/:workspaceId")
  .get(protect, c.getWorkspace)
  .put(change, c.updateWorkspace)
  .delete(change, c.deleteWorkspace);
router.post("/:workspaceId/members", change, c.addMember);
router
  .route("/:workspaceId/members/:userId")
  .put(change, c.updateMemberRole)
  .delete(change, c.removeMember);
router.route("/:workspaceId/invite").post(change, c.createInvite).delete(change, c.revokeInvite);
router.post("/:workspaceId/emojis", change, c.addEmoji);
router.delete("/:workspaceId/emojis/:name", change, c.removeEmoji);
router.route("/:workspaceId/groups/:handle").put(change, c.saveUserGroup).delete(change, c.removeUserGroup);

module.exports = router;
