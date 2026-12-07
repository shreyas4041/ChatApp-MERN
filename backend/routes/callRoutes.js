const express = require("express");
const callControllerModule = require("../controllers/callController");
const { wrapController } = require("../utils/asyncHandler");
const { protect } = require("../middleware/authMiddleware");
const { messageMutationLimiter } = require("../middleware/rateLimiters");

const {
  getCallHistory,
  deleteCallLog,
  clearCallHistory,
  getUnseenMissedCount,
  markCallsSeen,
  getIceServers,
  submitCallQuality,
} = wrapController(callControllerModule);
const router = express.Router();

router.get("/", protect, getCallHistory);
router.get("/ice-servers", protect, getIceServers);
router.post("/quality", protect, submitCallQuality);
router.get("/unseen-count", protect, getUnseenMissedCount);
router.post("/seen", protect, markCallsSeen);
router.delete("/", protect, messageMutationLimiter, clearCallHistory);
router.delete("/:callId", protect, messageMutationLimiter, deleteCallLog);

module.exports = router;
