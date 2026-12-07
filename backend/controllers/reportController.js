const Report = require("../models/Report");
const User = require("../models/User");
const Message = require("../models/Message");
const { logEvent } = require("../services/eventLogService");
const { cancelRequestsBetween, refreshPeople } = require("../services/friendService");
const { emitToUsers } = require("../socketSetup");
const { isValidObjectId } = require("../utils/validation");

exports.createReport = async (req, res) => {
  const {
    reportedUserId,
    reason,
    details = "",
    conversationId,
    messageId,
    alsoBlocked = false,
  } = req.body || {};

  if (!isValidObjectId(reportedUserId)) {
    return res.status(400).json({ message: "A valid reported user is required." });
  }
  if (String(reportedUserId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot report yourself." });
  }
  if (!Report.REASONS.includes(reason)) {
    return res.status(400).json({ message: "Please select a valid report reason." });
  }
  if (typeof details !== "string" || details.length > 1000) {
    return res.status(400).json({ message: "Details must be 1000 characters or less." });
  }

  const target = await User.findById(reportedUserId).select("_id username");
  if (!target) {
    return res.status(404).json({ message: "Reported user not found." });
  }

  let messageSnapshot;
  let validMessageId;
  if (messageId && isValidObjectId(messageId)) {
    const msg = await Message.findById(messageId).select("content type fileName");
    if (msg) {
      validMessageId = msg._id;
      messageSnapshot = (msg.content || msg.fileName || `[${msg.type}]`).slice(0, 2000);
    }
  }

  const report = await Report.create({
    reporter: req.user._id,
    reported: reportedUserId,
    conversation: isValidObjectId(conversationId) ? conversationId : undefined,
    message: validMessageId,
    messageSnapshot,
    reason,
    details: details.trim(),
    alsoBlocked: Boolean(alsoBlocked),
  });

  if (alsoBlocked) {
    await User.updateOne(
      { _id: req.user._id },
      { $addToSet: { blockedUsers: reportedUserId } },
    );
    emitToUsers([reportedUserId], "blockedByUser", { blockedBy: req.user._id });
    await cancelRequestsBetween(req.user._id, reportedUserId);
    refreshPeople([req.user._id, reportedUserId]);
  }

  logEvent({
    level: "warn",
    source: "security",
    type: "user_reported",
    message: `${req.user.username} reported ${target.username} for ${reason}`,
    user: req.user._id,
    meta: { reportId: String(report._id), reportedUserId, reason },
  });

  res.status(201).json({
    message: "Thank you. Your report has been submitted for review.",
    reportId: report._id,
  });
};
