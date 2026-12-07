const CallLog = require("../models/CallLog");
const CallQualityReport = require("../models/CallQualityReport");
const { serializeForUser, populateLog } = require("../services/callLogService");
const { emitToUsers } = require("../socketSetup");
const { isValidObjectId } = require("../utils/validation");
const { getIceServers } = require("../services/iceService");

// GET /api/calls?limit=30&before=<ISO date>&filter=missed
exports.getCallHistory = async (req, res) => {
  const userId = req.user._id;
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);

  const query = { $or: [{ caller: userId }, { callee: userId }], hiddenFor: { $ne: userId } };

  if (req.query.before) {
    const before = new Date(req.query.before);
    if (Number.isNaN(before.getTime())) {
      return res.status(400).json({ message: "Invalid 'before' date" });
    }
    query.startedAt = { $lt: before };
  }
  // "Missed" means calls I RECEIVED and did not take.
  if (req.query.filter === "missed") {
    query.callee = userId;
    query.status = { $in: ["missed", "cancelled", "busy"] };
    delete query.$or;
  }

  const logs = await populateLog(CallLog.find(query).sort({ startedAt: -1 }).limit(limit));
  res.json(logs.map((log) => serializeForUser(log, userId)));
};

const unseenMissedQuery = (userId) => ({
  callee: userId,
  status: { $in: ["missed", "cancelled", "busy"] },
  seenByCallee: false,
  hiddenFor: { $ne: userId },
});

// GET /api/calls/unseen-count  (badge on the Calls tab)
exports.getUnseenMissedCount = async (req, res) => {
  res.json({ count: await CallLog.countDocuments(unseenMissedQuery(req.user._id)) });
};

// POST /api/calls/seen
exports.markCallsSeen = async (req, res) => {
  await CallLog.updateMany(unseenMissedQuery(req.user._id), { seenByCallee: true });
  res.json({ count: 0 });
};

// GET /api/calls/ice-servers  (STUN/TURN list used by calls and meetings)
exports.getIceServers = async (req, res) => {
  res.json({ iceServers: getIceServers(req.user._id) });
};

// DELETE /api/calls/:callId  (removes it from MY history only)
exports.deleteCallLog = async (req, res) => {
  const { callId } = req.params;
  if (!isValidObjectId(callId)) return res.status(400).json({ message: "Invalid call id" });

  const result = await CallLog.updateOne(
    { _id: callId, $or: [{ caller: req.user._id }, { callee: req.user._id }] },
    { $addToSet: { hiddenFor: req.user._id } },
  );
  if (result.matchedCount === 0) return res.status(404).json({ message: "Call not found" });
  emitToUsers([req.user._id], "callHistoryDeleted", { callId });
  res.json({ message: "Removed from history", callId });
};

// DELETE /api/calls  (clears MY whole history)
exports.clearCallHistory = async (req, res) => {
  await CallLog.updateMany(
    { $or: [{ caller: req.user._id }, { callee: req.user._id }] },
    { $addToSet: { hiddenFor: req.user._id } },
  );
  emitToUsers([req.user._id], "callHistoryCleared", {});
  res.json({ message: "Call history cleared" });
};

// POST /api/calls/quality
exports.submitCallQuality = async (req, res) => {
  const b = req.body || {};
  const kind = b.kind === "meeting" ? "meeting" : "call";
  const report = await CallQualityReport.create({
    user: req.user._id,
    kind,
    refId: typeof b.refId === "string" ? b.refId.slice(0, 80) : undefined,
    durationSec: Number(b.durationSec) || 0,
    avgRttMs: Number.isFinite(Number(b.avgRttMs)) ? Number(b.avgRttMs) : undefined,
    maxRttMs: Number.isFinite(Number(b.maxRttMs)) ? Number(b.maxRttMs) : undefined,
    packetLossPct: Number.isFinite(Number(b.packetLossPct)) ? Number(b.packetLossPct) : undefined,
    jitterMs: Number.isFinite(Number(b.jitterMs)) ? Number(b.jitterMs) : undefined,
    outgoingKbps: Number.isFinite(Number(b.outgoingKbps)) ? Number(b.outgoingKbps) : undefined,
    incomingKbps: Number.isFinite(Number(b.incomingKbps)) ? Number(b.incomingKbps) : undefined,
    candidateType: typeof b.candidateType === "string" ? b.candidateType.slice(0, 30) : undefined,
    connectionFailed: Boolean(b.connectionFailed),
    participants: Number(b.participants) || (kind === "call" ? 2 : 1),
    userAgent: (req.headers["user-agent"] || "").slice(0, 300),
  });
  res.status(201).json({ _id: report._id });
};
