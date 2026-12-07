const Workspace = require("../models/Workspace");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Webhook = require("../models/Webhook");
const { scheduleFileCleanup } = require("./fileCleanupService");
const {
  emitToUsers,
  joinUsersToConversationRoom,
  removeUsersFromConversationRoom,
} = require("../socketSetup");
const { idOf, emitConversationToMembers, loadConversationForUser } = require("../utils/conversationService");

const MANAGER_ROLES = ["owner", "admin"];

const roleOf = (workspace, userId) =>
  workspace?.members.find((m) => idOf(m.user) === idOf(userId))?.role || null;

const isWorkspaceManager = (workspace, userId) => MANAGER_ROLES.includes(roleOf(workspace, userId));

const loadWorkspaceRole = async (workspaceId, userId) => {
  if (!workspaceId) return null;
  const workspace = await Workspace.findById(workspaceId).select("members").lean();
  return roleOf(workspace, userId);
};

const addMemberToChannel = async (channel, userId) => {
  await Conversation.updateOne({ _id: channel._id }, { $addToSet: { members: userId } });
  joinUsersToConversationRoom([userId], channel._id);
  const full = await loadConversationForUser(channel._id, userId);
  emitToUsers([userId], "conversationAdded", full);
  await emitConversationToMembers(channel._id, "groupDetailsUpdated");
};

// Takes a person out of every channel of a workspace, keeping each channel managed.
const removeFromWorkspaceChannels = async (workspaceId, userId) => {
  const channels = await Conversation.find({ workspace: workspaceId, members: userId });
  for (const channel of channels) {
    channel.members.pull(userId);
    channel.admins.pull(userId);
    if (idOf(channel.admin) === idOf(userId)) {
      channel.admin = channel.admins[0] || channel.members[0] || undefined;
    }
    if (channel.admin) channel.admins.addToSet(channel.admin);
    await channel.save();
    removeUsersFromConversationRoom([userId], channel._id);
    emitToUsers([userId], "conversationDeleted", { conversationId: channel._id });
    await emitConversationToMembers(channel._id, "groupDetailsUpdated");
  }
};

const announceWorkspace = (workspace) =>
  emitToUsers(
    workspace.members.map((m) => m.user),
    "workspaceUpdated",
    { workspaceId: String(workspace._id) },
  );

const destroyWorkspace = async (workspace) => {
  const channels = await Conversation.find({ workspace: workspace._id }).select("_id members");
  const ids = channels.map((c) => c._id);
  const files = await Message.find({ conversation: { $in: ids }, fileUrl: { $ne: null } }).select("fileUrl");

  await Promise.all([
    Message.deleteMany({ conversation: { $in: ids } }),
    Webhook.deleteMany({ conversation: { $in: ids } }),
    Conversation.deleteMany({ _id: { $in: ids } }),
    Workspace.deleteOne({ _id: workspace._id }),
  ]);
  scheduleFileCleanup([...files.map((f) => f.fileUrl), ...workspace.emojis.map((e) => e.url)]);

  channels.forEach((channel) => {
    removeUsersFromConversationRoom(channel.members, channel._id);
    emitToUsers(channel.members, "conversationDeleted", { conversationId: channel._id });
  });
  emitToUsers(workspace.members.map((m) => m.user), "workspaceRemoved", {
    workspaceId: String(workspace._id),
  });
};

module.exports = {
  destroyWorkspace,
  roleOf,
  isWorkspaceManager,
  loadWorkspaceRole,
  addMemberToChannel,
  removeFromWorkspaceChannels,
  announceWorkspace,
};
