const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const UAParser = require("ua-parser-js");
const Session = require("../models/Session");
const config = require("../config");
const { getClientIp } = require("../middleware/securityLogger");

// jwt "expiresIn" accepts "7d" / 3600 / "12h"; Session needs an absolute date.
const getExpiryDate = (token) => {
  const { exp } = jwt.decode(token);
  return new Date(exp * 1000);
};

const describeDevice = (userAgent = "") => {
  const { browser, os, device } = new UAParser(userAgent).getResult();
  const browserName = browser.name || "Unknown browser";
  const osName = os.name || "Unknown OS";
  const deviceType =
    device.type === "mobile" ? "mobile" : device.type === "tablet" ? "tablet" : "desktop";
  return {
    browser: browserName,
    os: osName,
    deviceType,
    deviceName: `${browserName} on ${osName}`,
  };
};

// Creates the session row and the JWT bound to it.
const createSession = async (user, req) => {
  const userAgent = req.headers["user-agent"] || "";
  const sessionId = new mongoose.Types.ObjectId();

  const token = jwt.sign({ id: user._id, sid: sessionId }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });

  const session = await Session.create({
    _id: sessionId,
    user: user._id,
    ...describeDevice(userAgent),
    ip: getClientIp(req),
    userAgent: userAgent.slice(0, 512),
    expiresAt: getExpiryDate(token),
  });

  return { token, session };
};

const serializeSession = (session, currentSessionId) => ({
  _id: session._id,
  deviceName: session.deviceName,
  browser: session.browser,
  os: session.os,
  deviceType: session.deviceType,
  ip: session.ip,
  lastActiveAt: session.lastActiveAt,
  createdAt: session.createdAt,
  isCurrent: String(session._id) === String(currentSessionId),
});

module.exports = { createSession, serializeSession, describeDevice };
