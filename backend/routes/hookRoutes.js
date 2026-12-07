const express = require("express");
const controller = require("../controllers/channelController");
const { asyncHandler } = require("../utils/asyncHandler");
const { webhookLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

router.post("/:token", webhookLimiter, asyncHandler(controller.receiveWebhook));

module.exports = router;
