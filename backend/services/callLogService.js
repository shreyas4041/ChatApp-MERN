const CallLog = require("../models/CallLog");
const { emitToUsers } = require("../socketSetup");
const { SENDER_FIELDS, idOf } = require("../utils/conversationService");

// Shape one log for one viewer: "outgoing"/"incoming" plus the OTHER person.
const serializeForUser = (log, viewerId) => {
  const outgoing = idOf(log.caller) === idOf(viewerId);
  const peer = outgoing ? log.callee : log.caller;
  return {
    _id: log._id,
    direction: outgoing ? "outgoing" : "incoming",
    // What the viewer experienced: a call they never picked up is "missed"
    // for them even when the caller cancelled it.
    status:
      !outgoing && (log.status === "cancelled" || log.status === "busy")
        ? "missed"
        : log.status,
    callType: log.callType,
    startedAt: log.startedAt,
    answeredAt: log.answeredAt,
    endedAt: log.endedAt,
    duration: log.duration,
    peer: peer && peer.username ? peer : { _id: idOf(peer) },
  };
};

const populateLog = (query) =>
  query.populate("caller", SENDER_FIELDS).populate("callee", SENDER_FIELDS);

const broadcast = async (logId) => {
  const log = await populateLog(CallLog.findById(logId));
  if (!log) return;
  [log.caller, log.callee].forEach((user) => {
    emitToUsers([user._id], "callLogUpdated", serializeForUser(log, user._id));
  });
};

const createLog = async ({ callerId, calleeId, callType, status = "ringing" }) => {
  const log = await CallLog.create({
    caller: callerId,
    callee: calleeId,
    callType: callType === "video" ? "video" : "audio",
    status,
    ...(status !== "ringing" && { endedAt: new Date() }),
  });
  if (status !== "ringing") broadcast(log._id).catch(() => {});
  return log;
};

const markAnswered = async (logId) => {
  const log = await CallLog.findByIdAndUpdate(
    logId,
    { status: "ongoing", answeredAt: new Date() },
    { new: true },
  );
  if (log) broadcast(log._id).catch(() => {});
  return log;
};

// Final status + conversation length, then push the update to both users.
const finishLog = async (logId, status, answeredAt) => {
  const endedAt = new Date();
  const duration = answeredAt
    ? Math.max(0, Math.round((endedAt - new Date(answeredAt)) / 1000))
    : 0;
  await CallLog.updateOne({ _id: logId }, { status, endedAt, duration });
  broadcast(logId).catch((err) => console.error("callLog broadcast failed:", err.message));
};

module.exports = { createLog, markAnswered, finishLog, serializeForUser, populateLog };
