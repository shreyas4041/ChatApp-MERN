const crypto = require("crypto");
const Workspace = require("../models/Workspace");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const { notify } = require("../services/notificationService");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const {
  emitToUsers,
  joinUsersToConversationRoom,
} = require("../socketSetup");
const {
  roleOf,
  isWorkspaceManager,
  addMemberToChannel,
  removeFromWorkspaceChannels,
  announceWorkspace,
  destroyWorkspace,
} = require("../services/workspaceService");
const { SENDER_FIELDS, idOf, emitConversationToMembers } = require("../utils/conversationService");
const { isValidObjectId, isNonEmptyString, HttpError } = require("../utils/validation");

const RESERVED_HANDLES = ["channel", "here", "everyone"];
const IMAGE_URL = /^\/uploads\/[\w./-]+\.(png|jpe?g|gif|webp)$/i;

const findWorkspace = async (req, { manager = false } = {}) => {
  const { workspaceId } = req.params;
  if (!isValidObjectId(workspaceId)) throw new HttpError(400, "Invalid workspace ID");
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace || !roleOf(workspace, req.user._id)) {
    throw new HttpError(404, "Workspace not found");
  }
  if (manager && !isWorkspaceManager(workspace, req.user._id)) {
    throw new HttpError(403, "Only a workspace owner or admin can do this.");
  }
  return workspace;
};

const serialize = (workspace, viewerId, { full = false } = {}) => ({
  _id: workspace._id,
  name: workspace.name,
  owner: workspace.owner,
  myRole: roleOf(workspace, viewerId),
  memberCount: workspace.members.length,
  emojis: workspace.emojis,
  userGroups: workspace.userGroups,
  ...(full && { members: workspace.members }),
  ...(isWorkspaceManager(workspace, viewerId) && { inviteCode: workspace.inviteCode || null }),
});

const respond = async (req, res, workspace, status = 200) => {
  await workspace.populate("members.user", SENDER_FIELDS);
  // roleOf() compares ids, so it works on populated members too.
  res.status(status).json(serialize(workspace, req.user._id, { full: true }));
};

const generalChannel = (workspaceId) =>
  Conversation.findOne({ workspace: workspaceId, isChannel: true, name: "general" });

// Everyone except guests starts in #general.
const joinGeneral = async (workspace, userId) => {
  const general = await generalChannel(workspace._id);
  if (general && !general.archivedAt) await addMemberToChannel(general, userId);
};

exports.listWorkspaces = async (req, res) => {
  const workspaces = await Workspace.find({ "members.user": req.user._id }).sort({ name: 1 });
  res.json(workspaces.map((w) => serialize(w, req.user._id)));
};

exports.createWorkspace = async (req, res) => {
  const { name } = req.body || {};
  if (!isNonEmptyString(name) || name.trim().length > 50) {
    throw new HttpError(400, "Workspace name is required (max 50 characters).");
  }
  if ((await Workspace.countDocuments({ owner: req.user._id })) >= 10) {
    throw new HttpError(400, "You can own at most 10 workspaces.");
  }
  const workspace = await Workspace.create({
    name: name.trim(),
    owner: req.user._id,
    members: [{ user: req.user._id, role: "owner" }],
  });
  const general = await Conversation.create({
    name: "general",
    topic: "Company-wide announcements and chat",
    visibility: "public",
    workspace: workspace._id,
    isGroupChat: true,
    isChannel: true,
    members: [req.user._id],
    admin: req.user._id,
    admins: [req.user._id],
  });
  joinUsersToConversationRoom([req.user._id], general._id);
  await emitConversationToMembers(general._id, "conversationAdded");
  await respond(req, res, workspace, 201);
};

exports.getWorkspace = async (req, res) => {
  await respond(req, res, await findWorkspace(req));
};

exports.updateWorkspace = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  const { name } = req.body || {};
  if (!isNonEmptyString(name) || name.trim().length > 50) {
    throw new HttpError(400, "Workspace name is required (max 50 characters).");
  }
  workspace.name = name.trim();
  await workspace.save();
  announceWorkspace(workspace);
  await respond(req, res, workspace);
};

exports.deleteWorkspace = async (req, res) => {
  const workspace = await findWorkspace(req);
  if (idOf(workspace.owner) !== idOf(req.user._id)) {
    throw new HttpError(403, "Only the owner can delete a workspace.");
  }
  await destroyWorkspace(workspace);
  res.json({ _id: workspace._id });
};

// Which roles the requester may hand out.
const assertCanAssign = (workspace, actorId, role) => {
  const isOwner = roleOf(workspace, actorId) === "owner";
  const allowed = isOwner ? ["owner", "admin", "member", "guest"] : ["member", "guest"];
  if (!allowed.includes(role)) {
    throw new HttpError(403, "You cannot give that role.");
  }
};

exports.addMember = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  const { userId, role = "member" } = req.body || {};
  if (!isValidObjectId(userId)) throw new HttpError(400, "Invalid user");
  if (role === "owner") throw new HttpError(400, "Add the person first, then transfer ownership.");
  assertCanAssign(workspace, req.user._id, role);
  if (roleOf(workspace, userId)) throw new HttpError(400, "Already in this workspace.");
  const user = await User.findOne({ _id: userId, blockedUsers: { $ne: req.user._id } }).select("_id");
  if (!user) throw new HttpError(404, "User not found");

  workspace.members.push({ user: userId, role });
  await workspace.save();
  if (role !== "guest") await joinGeneral(workspace, userId);
  announceWorkspace(workspace);
  await notify({
    recipient: String(userId),
    type: "workspaceInvite",
    content: `${req.user.username} added you to the "${workspace.name}" workspace.`,
    relatedEntity: workspace._id,
    relatedUser: req.user._id,
  });
  await respond(req, res, workspace, 201);
};

exports.updateMemberRole = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  const { userId } = req.params;
  const { role } = req.body || {};
  const target = workspace.members.find((m) => idOf(m.user) === userId);
  if (!target) throw new HttpError(404, "That person is not in this workspace.");
  if (target.role === "owner") throw new HttpError(400, "Transfer ownership to someone else first.");
  if (target.role === "admin" && roleOf(workspace, req.user._id) !== "owner") {
    throw new HttpError(403, "Only the owner can change an admin.");
  }
  assertCanAssign(workspace, req.user._id, role);

  if (role === "owner") {
    const previous = workspace.members.find((m) => m.role === "owner");
    if (previous) previous.role = "admin";
    workspace.owner = target.user;
  }
  target.role = role;
  await workspace.save();
  announceWorkspace(workspace);
  await respond(req, res, workspace);
};

// Admin removal, or leaving (userId = yourself).
exports.removeMember = async (req, res) => {
  const workspace = await findWorkspace(req);
  const { userId } = req.params;
  const targetRole = roleOf(workspace, userId);
  if (!targetRole) throw new HttpError(404, "That person is not in this workspace.");
  const leaving = userId === idOf(req.user._id);

  if (targetRole === "owner") {
    throw new HttpError(400, "The owner cannot leave. Transfer ownership or delete the workspace.");
  }
  if (!leaving) {
    if (!isWorkspaceManager(workspace, req.user._id)) {
      throw new HttpError(403, "Only a workspace admin can remove people.");
    }
    if (targetRole === "admin" && roleOf(workspace, req.user._id) !== "owner") {
      throw new HttpError(403, "Only the owner can remove an admin.");
    }
  }

  workspace.members = workspace.members.filter((m) => idOf(m.user) !== userId);
  workspace.userGroups.forEach((group) => group.members.pull(userId));
  await workspace.save();
  await removeFromWorkspaceChannels(workspace._id, userId);
  emitToUsers([userId], "workspaceRemoved", { workspaceId: String(workspace._id) });
  announceWorkspace(workspace);
  res.json({ _id: workspace._id, removed: userId });
};

exports.createInvite = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  workspace.inviteCode = crypto.randomBytes(9).toString("base64url");
  await workspace.save();
  await respond(req, res, workspace);
};

exports.revokeInvite = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  workspace.inviteCode = undefined;
  await workspace.save();
  await respond(req, res, workspace);
};

// POST /api/workspaces/join { code }
exports.joinWorkspace = async (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  const workspace = code && (await Workspace.findOne({ inviteCode: code }));
  if (!workspace) throw new HttpError(404, "That invite code is invalid or was revoked.");
  if (!roleOf(workspace, req.user._id)) {
    workspace.members.push({ user: req.user._id, role: "member" });
    await workspace.save();
    await joinGeneral(workspace, req.user._id);
    announceWorkspace(workspace);
  }
  await respond(req, res, workspace);
};

// ----- Custom emoji (upload the image first, then register it here) -----
exports.addEmoji = async (req, res) => {
  const workspace = await findWorkspace(req);
  if (roleOf(workspace, req.user._id) === "guest") {
    throw new HttpError(403, "Guests cannot add emoji.");
  }
  const name = String(req.body?.name || "").toLowerCase().replace(/^:|:$/g, "");
  const url = req.body?.url;
  if (!/^[a-z0-9_+-]{2,32}$/.test(name)) {
    throw new HttpError(400, "Emoji names use letters, numbers, - and _ (2 to 32).");
  }
  if (typeof url !== "string" || url.includes("..") || !IMAGE_URL.test(url)) {
    throw new HttpError(400, "Upload an image for the emoji.");
  }
  if (workspace.emojis.some((e) => e.name === name)) {
    throw new HttpError(409, "That emoji name is taken.");
  }
  if (workspace.emojis.length >= 100) throw new HttpError(400, "A workspace can have 100 emoji.");

  workspace.emojis.push({ name, url, createdBy: req.user._id });
  await workspace.save();
  announceWorkspace(workspace);
  await respond(req, res, workspace, 201);
};

exports.removeEmoji = async (req, res) => {
  const workspace = await findWorkspace(req);
  const emoji = workspace.emojis.find((e) => e.name === req.params.name);
  if (!emoji) throw new HttpError(404, "Emoji not found");
  if (idOf(emoji.createdBy) !== idOf(req.user._id) && !isWorkspaceManager(workspace, req.user._id)) {
    throw new HttpError(403, "Only its creator or an admin can remove this emoji.");
  }
  const { url } = emoji;
  workspace.emojis = workspace.emojis.filter((e) => e.name !== req.params.name);
  await workspace.save();
  scheduleFileCleanup(url);
  announceWorkspace(workspace);
  await respond(req, res, workspace);
};

// ----- User groups (@developers) -----
// PUT /api/workspaces/:workspaceId/groups/:handle { name?, memberIds }
exports.saveUserGroup = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  const handle = String(req.params.handle || "").toLowerCase().replace(/^@/, "");
  const { name = "", memberIds } = req.body || {};
  if (!/^[a-z0-9_-]{2,30}$/.test(handle) || RESERVED_HANDLES.includes(handle)) {
    throw new HttpError(400, "Use letters, numbers, - and _ for the handle (not channel, here or everyone).");
  }
  if (!Array.isArray(memberIds) || !memberIds.every((id) => isValidObjectId(id) && roleOf(workspace, id))) {
    throw new HttpError(400, "Group members must belong to the workspace.");
  }
  if (await User.exists({ _id: { $in: workspace.members.map((m) => m.user) }, username: handle })) {
    throw new HttpError(409, "A person already uses that name.");
  }

  const group = { handle, name: String(name).trim().slice(0, 50), members: [...new Set(memberIds)] };
  const index = workspace.userGroups.findIndex((g) => g.handle === handle);
  if (index >= 0) workspace.userGroups.splice(index, 1, group);
  else if (workspace.userGroups.length >= 50) throw new HttpError(400, "A workspace can have 50 groups.");
  else workspace.userGroups.push(group);
  await workspace.save();
  announceWorkspace(workspace);
  await respond(req, res, workspace);
};

exports.removeUserGroup = async (req, res) => {
  const workspace = await findWorkspace(req, { manager: true });
  workspace.userGroups = workspace.userGroups.filter((g) => g.handle !== req.params.handle);
  await workspace.save();
  announceWorkspace(workspace);
  await respond(req, res, workspace);
};
