const express = require("express");
const controller = require("../controllers/channelController");
const { wrapController } = require("../utils/asyncHandler");
const { protect } = require("../middleware/authMiddleware");
const { messageMutationLimiter } = require("../middleware/rateLimiters");

const c = wrapController(controller);
const router = express.Router();

router.get("/browse", protect, c.browseChannels);
router.post("/", protect, messageMutationLimiter, c.createChannel);
router.put("/:channelId", protect, messageMutationLimiter, c.updateChannel);
router.post("/:channelId/join", protect, messageMutationLimiter, c.joinChannel);
router.put("/:channelId/archive", protect, messageMutationLimiter, c.archiveChannel);
router
  .route("/:channelId/webhooks")
  .get(protect, c.listWebhooks)
  .post(protect, messageMutationLimiter, c.createWebhook);
router.delete("/:channelId/webhooks/:webhookId", protect, messageMutationLimiter, c.deleteWebhook);

module.exports = router;
