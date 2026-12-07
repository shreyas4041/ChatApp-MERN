const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Session = require("../models/Session");
const config = require("../config");
const { logSecurityEvent } = require("./securityLogger");
const { getRestriction } = require("../utils/accountStatus");

const SESSION_TOUCH_INTERVAL_MS = 60 * 1000;

exports.protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    logSecurityEvent("missing_bearer_token", {}, req);
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);

    // The token is only valid while its session row exists, so "log out from
    // that device" takes effect immediately. Tokens without a session id
    // (issued before sessions existed) are refused.
    const session = decoded.sid
      ? await Session.findOne({ _id: decoded.sid, user: decoded.id })
      : null;
    if (!session) {
      logSecurityEvent("session_missing_or_revoked", { decodedUserId: decoded.id }, req);
      return res.status(401).json({ message: "Session expired. Please log in again." });
    }

    req.user = await User.findById(decoded.id).select("-password");
    if (!req.user) {
      logSecurityEvent("token_user_not_found", { decodedUserId: decoded.id }, req);
      return res.status(401).json({ message: "User not found" });
    }

    const restriction = await getRestriction(req.user);
    if (restriction) {
      return res.status(403).json(restriction);
    }

    req.sessionId = String(session._id);

    // "Last active" without writing on every single request.
    if (Date.now() - session.lastActiveAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
      Session.updateOne({ _id: session._id }, { lastActiveAt: new Date() }).catch(() => {});
    }
    next();
  } catch (error) {
    logSecurityEvent("token_verification_failed", { error: error.message }, req);
    return res.status(401).json({ message: "Not authorized, token failed" });
  }
};
