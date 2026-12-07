const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { friendRequestLimiter } = require("../middleware/rateLimiters");
const reportController = require("../controllers/reportController");
const { wrapController } = require("../utils/asyncHandler");

const { createReport } = wrapController(reportController);
const router = express.Router();

router.post("/", protect, friendRequestLimiter, createReport);

module.exports = router;
