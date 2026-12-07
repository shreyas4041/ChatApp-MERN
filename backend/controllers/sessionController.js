const Session = require("../models/Session");
const { serializeSession } = require("../services/sessionService");
const { getIo } = require("../socketSetup");
const { isValidObjectId } = require("../utils/validation");

// Tells the device it was signed out and drops its sockets right away.
const kickSessions = (sessionIds) => {
  const io = getIo();
  sessionIds.forEach((id) => {
    const room = `session:${id}`;
    io.to(room).emit("sessionRevoked", { sessionId: String(id) });
    io.in(room).disconnectSockets(true);
  });
};

exports.listSessions = async (req, res) => {
  const sessions = await Session.find({ user: req.user._id }).sort({
    lastActiveAt: -1,
  });
  res.json(sessions.map((s) => serializeSession(s, req.sessionId)));
};

// Sign out of THIS device.
exports.logout = async (req, res) => {
  await Session.deleteOne({ _id: req.sessionId, user: req.user._id });
  kickSessions([req.sessionId]);
  res.json({ message: "Logged out" });
};

// Sign out of one specific device.
exports.revokeSession = async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidObjectId(sessionId)) {
    return res.status(400).json({ message: "Invalid session id" });
  }
  const result = await Session.deleteOne({ _id: sessionId, user: req.user._id });
  if (result.deletedCount === 0) {
    return res.status(404).json({ message: "Session not found" });
  }
  kickSessions([sessionId]);
  res.json({ message: "Device logged out", sessionId });
};

// Sign out of every device except this one.
exports.revokeOtherSessions = async (req, res) => {
  const others = await Session.find({
    user: req.user._id,
    _id: { $ne: req.sessionId },
  }).select("_id");
  const ids = others.map((s) => s._id);
  await Session.deleteMany({ _id: { $in: ids } });
  kickSessions(ids);
  res.json({ message: "Logged out of all other devices", count: ids.length });
};
