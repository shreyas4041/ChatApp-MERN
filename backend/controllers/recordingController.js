const Recording = require("../models/Recording");
const config = require("../config");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const { sendEmail } = require("../services/emailService");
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
  const link = `${baseUrl}${recording.fileUrl}`;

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

exports.saveRecordingTranscript = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) return res.status(400).json({ message: "Invalid recording ID" });
  const transcript = typeof req.body?.transcript === "string" ? req.body.transcript.trim().slice(0, 20000) : "";

  const updated = await Recording.findOneAndUpdate(
    { _id: id, owner: req.user._id },
    { $set: { transcript } },
    { new: true },
  );
  if (!updated) return res.status(404).json({ message: "Recording not found" });
  res.json(updated);
};
