const crypto = require("crypto");
const User = require("../models/User");
const { notify } = require("./notificationService");
const { getClientIp } = require("../middleware/securityLogger");

const deviceHash = (session) =>
  crypto.createHash("sha1").update(`${session.browser}|${session.os}|${session.deviceType}`).digest("hex").slice(0, 16);

/**
 * Called after every successful login/registration.
 *  - remembers when/where the user last logged in
 *  - alerts the user's OTHER devices when a never-before-seen browser/OS
 *    combination signs in (possible account takeover)
 */
const recordLogin = async (user, session, req, { firstLogin = false } = {}) => {
  const hash = deviceHash(session);
  const isNewDevice = !firstLogin && user.knownDevices.length > 0 && !user.knownDevices.includes(hash);

  await User.updateOne(
    { _id: user._id },
    {
      lastLoginAt: new Date(),
      lastLoginIp: getClientIp(req),
      ...(user.knownDevices.includes(hash)
        ? {}
        : { $push: { knownDevices: { $each: [hash], $slice: -20 } } }),
    },
  );

  if (isNewDevice) {
    await notify({
      recipient: user._id,
      type: "newDeviceLogin",
      content: `New login from ${session.deviceName} (${session.ip || "unknown IP"}). If this wasn't you, change your password in Settings and log out other devices.`,
    });
  }
  return isNewDevice;
};

module.exports = { recordLogin };
