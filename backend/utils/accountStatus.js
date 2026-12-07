const User = require("../models/User");

// Returns null when the account may be used, otherwise an object describing
// why not. Expired suspensions are lifted automatically.
const getRestriction = async (user) => {
  if (!user || user.accountStatus === "active" || !user.accountStatus) return null;

  if (user.accountStatus === "suspended" && user.suspendedUntil && user.suspendedUntil < new Date()) {
    await User.updateOne({ _id: user._id }, { accountStatus: "active", $unset: { suspendedUntil: 1, banReason: 1 } });
    user.accountStatus = "active";
    return null;
  }

  const reason = user.banReason ? ` Reason: ${user.banReason}` : "";
  if (user.accountStatus === "banned") {
    return { code: "ACCOUNT_RESTRICTED", message: `This account has been banned.${reason}` };
  }
  const until = user.suspendedUntil ? ` until ${user.suspendedUntil.toUTCString()}` : "";
  return { code: "ACCOUNT_RESTRICTED", message: `This account is suspended${until}.${reason}` };
};

module.exports = { getRestriction };
