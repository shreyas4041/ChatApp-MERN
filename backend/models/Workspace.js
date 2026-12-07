const mongoose = require("mongoose");

const { ObjectId } = mongoose.Schema.Types;
const ROLES = ["owner", "admin", "member", "guest"];

const workspaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    owner: { type: ObjectId, ref: "User", required: true },
    members: [
      {
        _id: false,
        user: { type: ObjectId, ref: "User", required: true },
        role: { type: String, enum: ROLES, default: "member" },
        joinedAt: { type: Date, default: Date.now },
      },
    ],
    inviteCode: { type: String, index: { unique: true, sparse: true } },
    // Custom emoji, used in messages and reactions as :name:
    emojis: [
      {
        _id: false,
        name: { type: String, required: true, maxlength: 32 },
        url: { type: String, required: true },
        createdBy: { type: ObjectId, ref: "User" },
      },
    ],
    // User groups: @handle mentions everyone in the group.
    userGroups: [
      {
        _id: false,
        handle: { type: String, required: true, maxlength: 30 },
        name: { type: String, trim: true, maxlength: 50 },
        members: [{ type: ObjectId, ref: "User" }],
      },
    ],
  },
  { timestamps: true },
);

workspaceSchema.index({ "members.user": 1 });

module.exports = mongoose.model("Workspace", workspaceSchema);
module.exports.ROLES = ROLES;
