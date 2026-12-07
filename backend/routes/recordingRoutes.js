const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { protect } = require("../middleware/authMiddleware");
const { uploadLimiter, messageMutationLimiter } = require("../middleware/rateLimiters");
const recordingController = require("../controllers/recordingController");
const { wrapController } = require("../utils/asyncHandler");

const {
  listRecordings,
  uploadRecording,
  deleteRecording,
  emailRecording,
  getDriveStatus,
  getDriveAuthUrl,
  driveCallback,
  syncRecordingToDrive,
  disconnectDrive,
} = wrapController(recordingController);

const recordingsDir = path.join(__dirname, "../uploads/recordings");
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(recordingsDir, { recursive: true });
    cb(null, recordingsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || ".webm").toLowerCase() || ".webm";
    cb(null, `rec-${req.user._id}-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["video/webm", "audio/webm", "video/mp4", "audio/mp4", "audio/ogg"];
    if (allowed.includes((file.mimetype || "").split(";")[0])) return cb(null, true);
    cb(new Error("Unsupported recording format"));
  },
});

const router = express.Router();

router.get("/drive/status", protect, getDriveStatus);
router.get("/drive/auth-url", protect, getDriveAuthUrl);
router.get("/drive/callback", driveCallback);
router.delete("/drive/disconnect", protect, disconnectDrive);

router.get("/", protect, listRecordings);
router.post("/", protect, uploadLimiter, upload.single("recording"), uploadRecording);
router.delete("/:id", protect, messageMutationLimiter, deleteRecording);
router.post("/:id/email", protect, messageMutationLimiter, emailRecording);
router.post("/:id/drive", protect, messageMutationLimiter, syncRecordingToDrive);

module.exports = router;
