const User = require("../models/User");
const Session = require("../models/Session");
const { getIo } = require("../socketSetup");
const { notify } = require("./notificationService");

// Deletes every session of a user and kicks their live sockets.
const revokeAllSessions = async (userId) => {
  const sessions = await Session.find({ user: userId }).select("_id");
  await Session.deleteMany({ user: userId });
  try {
    const io = getIo();
    sessions.forEach((s) => {
      io.to(`session:${s._id}`).emit("sessionRevoked", { sessionId: String(s._id), reason: "admin" });
      io.in(`session:${s._id}`).disconnectSockets(true);
    });
  } catch (e) {
    /* socket server not ready */
  }
  return sessions.length;
};

const suspendUser = async (userId, { until = null, reason = "" } = {}) => {
  await User.updateOne(
    { _id: userId },
    { accountStatus: "suspended", suspendedUntil: until, banReason: reason },
  );
  return revokeAllSessions(userId);
};

const banUser = async (userId, reason = "") => {
  await User.updateOne(
    { _id: userId },
    { accountStatus: "banned", banReason: reason, $unset: { suspendedUntil: 1 } },
  );
  return revokeAllSessions(userId);
};

const restoreUser = (userId) =>
  User.updateOne(
    { _id: userId },
    { accountStatus: "active", $unset: { suspendedUntil: 1, banReason: 1 } },
  );

const warnUser = (userId, message, adminId) =>
  notify({
    recipient: userId,
    type: "accountWarning",
    content: `Notice from the ${require("../config").appName} team: ${message}`.slice(0, 500),
    relatedUser: adminId,
  });

module.exports = { revokeAllSessions, suspendUser, banUser, restoreUser, warnUser };
