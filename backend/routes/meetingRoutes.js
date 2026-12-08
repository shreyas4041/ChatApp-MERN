const express = require("express");
const meetingControllerModule = require("../controllers/meetingController");
const { wrapController } = require("../utils/asyncHandler");
const { protect } = require("../middleware/authMiddleware");
const { profileUpdateLimiter, messageMutationLimiter } = require("../middleware/rateLimiters");

const {
  createMeeting,
  listMeetings,
  getMeeting,
  cancelMeeting,
  endMeeting,
  startOrJoinGroupCall,
  getActiveGroupCall,
  escalateCallToMeeting,
  getAttendance,
  getMeetingIcs,
  getSfuToken,
} = wrapController(meetingControllerModule);
const router = express.Router();

router.route("/").get(protect, listMeetings).post(protect, profileUpdateLimiter, createMeeting);
router.post("/escalate", protect, profileUpdateLimiter, escalateCallToMeeting);
router.post("/group/:conversationId", protect, messageMutationLimiter, startOrJoinGroupCall);
router.get("/group/:conversationId/active", protect, getActiveGroupCall);
router.route("/:code").get(protect, getMeeting).delete(protect, profileUpdateLimiter, cancelMeeting);
router.get("/:code/attendance", protect, getAttendance);
router.get("/:code/ics", protect, getMeetingIcs);
router.get("/:code/sfu-token", protect, getSfuToken);
router.post("/:code/end", protect, profileUpdateLimiter, endMeeting);

module.exports = router;
