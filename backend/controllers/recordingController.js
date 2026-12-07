const Recording = require("../models/Recording");
const User = require("../models/User");
const config = require("../config");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const { sendEmail } = require("../services/emailService");
const drive = require("../services/googleDriveService");
const { isValidObjectId } = require("../utils/validation");

exports.listRecordings = async (req, res) => {
  const items = await Recording.find({ owner: req.user._id })
    .sort({ createdAt: -1 })
    .limit(100);
  res.json(items);
};

exports.uploadRecording = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "Recording file is required." });
  }

  const title =
    typeof req.body?.title === "string" && req.body.title.trim()
      ? req.body.title.trim().slice(0, 140)
      : `Vynora ${req.body?.sourceType === "meeting" ? "meeting" : "call"} recording`;
  const sourceType = req.body?.sourceType === "meeting" ? "meeting" : "call";
  const duration = Math.max(0, Number(req.body?.duration) || 0);
  let participants = [];
  if (typeof req.body?.participants === "string") {
    try {
      const parsed = JSON.parse(req.body.participants);
      if (Array.isArray(parsed)) participants = parsed.map(String).slice(0, 20);
    } catch {
      participants = req.body.participants
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20);
    }
  }

  const recording = await Recording.create({
    owner: req.user._id,
    title,
    sourceType,
    duration,
    fileUrl: `/uploads/recordings/${req.file.filename}`,
    fileName: req.file.filename,
    fileSize: req.file.size,
    mimeType: req.file.mimetype || "video/webm",
    participants,
  });

  // Auto-sync to the user's connected Google Drive if enabled.
  if (req.user.googleDrive?.connected && drive.isConfigured()) {
    try {
      const uploaded = await drive.uploadRecordingToDrive(req.user._id, recording);
      recording.driveFileId = uploaded.id;
      recording.driveWebViewLink = uploaded.webViewLink;
      recording.syncedToDriveAt = new Date();
      await recording.save();
    } catch (err) {
      console.warn("[recordings] Auto Google Drive sync failed:", err.message);
    }
  }

  res.status(201).json(recording);
};

exports.deleteRecording = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid recording ID" });

  const deleted = await Recording.findOneAndDelete({ _id: id, owner: req.user._id });
  if (!deleted) return res.status(404).json({ message: "Recording not found" });

  if (deleted.fileUrl) scheduleFileCleanup(deleted.fileUrl);
  res.json({ message: "Recording deleted", _id: deleted._id });
};

exports.emailRecording = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid recording ID" });

  const recording = await Recording.findOne({ _id: id, owner: req.user._id });
  if (!recording) return res.status(404).json({ message: "Recording not found" });

  const baseUrl = config.allowedOrigins[0] || `http://localhost:${config.port}`;
  const link = recording.driveWebViewLink || `${baseUrl}${recording.fileUrl}`;

  const result = await sendEmail({
    to: req.user.email,
    subject: `${config.appName} recording: ${recording.title}`,
    text: `Your ${recording.sourceType} recording "${recording.title}" (${recording.duration}s) is ready.\n\nOpen: ${link}`,
    html: `<p>Your ${recording.sourceType} recording <strong>${recording.title}</strong> (${recording.duration}s) is ready.</p><p><a href="${link}">Open recording</a></p>`,
  });

  res.json({
    message: result.delivered
      ? `Recording link sent to ${req.user.email}`
      : `Recording link logged for ${req.user.email} (configure SMTP to send email)`,
    link,
  });
};

exports.getDriveStatus = async (req, res) => {
  res.json({
    configured: drive.isConfigured(),
    connected: Boolean(req.user.googleDrive?.connected),
    email: req.user.googleDrive?.email || req.user.email,
  });
};

exports.getDriveAuthUrl = async (req, res) => {
  if (!drive.isConfigured()) {
    return res.status(400).json({
      message: "Google Drive OAuth is not configured on the server (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET).",
    });
  }
  const url = drive.getAuthUrl(req.user._id, req.user.email);
  res.json({ url });
};

exports.driveCallback = async (req, res) => {
  const { code, state } = req.query;
  const frontendUrl = config.allowedOrigins[0] || "http://localhost:3000";
  if (!code || !state) {
    return res.redirect(`${frontendUrl}/calls?tab=recordings&drive=error`);
  }
  try {
    await drive.exchangeCodeAndSave(String(code), String(state));
    return res.redirect(`${frontendUrl}/calls?tab=recordings&drive=connected`);
  } catch (err) {
    console.error("[driveCallback] failed:", err.message);
    return res.redirect(`${frontendUrl}/calls?tab=recordings&drive=error`);
  }
};

exports.syncRecordingToDrive = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid recording ID" });

  const recording = await Recording.findOne({ _id: id, owner: req.user._id });
  if (!recording) return res.status(404).json({ message: "Recording not found" });

  try {
    const uploaded = await drive.uploadRecordingToDrive(req.user._id, recording);
    recording.driveFileId = uploaded.id;
    recording.driveWebViewLink = uploaded.webViewLink;
    recording.syncedToDriveAt = new Date();
    await recording.save();
    res.json(recording);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.disconnectDrive = async (req, res) => {
  await User.updateOne(
    { _id: req.user._id },
    {
      $set: { "googleDrive.connected": false, "googleDrive.email": "" },
      $unset: {
        "googleDrive.accessToken": 1,
        "googleDrive.refreshToken": 1,
        "googleDrive.expiresAt": 1,
      },
    },
  );
  res.json({ connected: false });
};
