const express = require("express");
const controller = require("../controllers/storyController");
const { wrapController } = require("../utils/asyncHandler");
const { protect } = require("../middleware/authMiddleware");
const { messageMutationLimiter } = require("../middleware/rateLimiters");

const c = wrapController(controller);
const router = express.Router();

router.route("/").get(protect, c.listStories).post(protect, messageMutationLimiter, c.createStory);
router.post("/:storyId/view", protect, c.viewStory);
router.delete("/:storyId", protect, messageMutationLimiter, c.deleteStory);

module.exports = router;
