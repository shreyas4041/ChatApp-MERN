const mongoose = require("mongoose");

// What admins did, and to whom. Never edited or deleted from the UI.
const auditLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    action: { type: String, required: true, index: true }, // "user.ban", "report.resolve", ...
    targetUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    summary: { type: String, maxlength: 500 },
    details: mongoose.Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: true },
);

auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
