const mongoose = require("mongoose");

// One document per logged-in device/browser. The session id is embedded in the
// JWT ("sid"), so deleting the document instantly invalidates that token.
const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    deviceName: { type: String, default: "Unknown device" },
    browser: String,
    os: String,
    deviceType: {
      type: String,
      enum: ["desktop", "mobile", "tablet"],
      default: "desktop",
    },
    ip: String,
    userAgent: { type: String, maxlength: 512 },
    lastActiveAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// MongoDB removes expired sessions automatically.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Session", sessionSchema);
