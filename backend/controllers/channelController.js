const crypto = require("crypto");
const Conversation = require("../models/Conversation");
const User = require("../models/User");
const Workspace = require("../models/Workspace");
const Webhook = require("../models/Webhook");
const { notifyMany } = require("../services/notificationService");
const { createAndBroadcastMessage } = require("../services/messageService");
const { joinUsersToConversationRoom } = require("../socketSetup");
const {
  roleOf,
  isWorkspaceManager,
  loadWorkspaceRole,
  addMemberToChannel,
} = require("../services/workspaceService");
const {
  idOf,
  isMember,
  isGroupAdmin,
  loadConversationForUser,
  emitConversationToMembers,
} = require("../utils/conversationService");
const { normalizeChannelName } = require("../utils/channels");
const { escapeRegex, isValidObjectId, HttpError } = require("../utils/validation");

const MAX_WEBHOOKS = 10;
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const text = (value, max, label) => {
  if (typeof value !== "string" || value.length > max) {
    throw new HttpError(400, `${label} must be ${max} characters or fewer.`);
  }
  return value.trim();
};

const nameTaken = (err) => {
  if (err.code === 11000) throw new HttpError(409, "A channel with that name already exists.");
  throw err;
};

const findChannel = async (id) => {
  if (!isValidObjectId(id)) throw new HttpError(400, "Invalid channel ID");
  const channel = await Conversation.findById(id);
  if (!channel || !channel.isChannel) throw new HttpError(404, "Channel not found");
  return channel;
};

// Channel admins, plus workspace owners/admins who are in the channel.
const findManagedChannel = async (req) => {
  const channel = await findChannel(req.params.channelId);
  if (!isMember(channel, req.user._id)) throw new HttpError(403, "Not a member of this channel");
  if (isGroupAdmin(channel, req.user._id)) return channel;
  const workspace = channel.workspace && (await Workspace.findById(channel.workspace).select("members"));
  if (workspace && isWorkspaceManager(workspace, req.user._id)) return channel;
  throw new HttpError(403, "Only a channel admin can do this.");
};

// POST /api/channels { name, topic?, description?, visibility?, workspaceId?, memberIds? }
exports.createChannel = async (req, res) => {
  const { name, topic = "", description = "", visibility = "public", workspaceId, memberIds = [] } =
    req.body || {};
  const slug = normalizeChannelName(name);
  if (!slug) throw new HttpError(400, "Give the channel a name, for example general.");
  if (!["public", "private"].includes(visibility)) {
    throw new HttpError(400, "A channel is either public or private.");
  }
  if (!Array.isArray(memberIds) || memberIds.length > 200 || !memberIds.every(isValidObjectId)) {
    throw new HttpError(400, "Invalid member list");
  }

  const others = [...new Set(memberIds.map(String))].filter((id) => id !== idOf(req.user._id));
  let workspace = null;
  if (workspaceId) {
    if (!isValidObjectId(workspaceId)) throw new HttpError(400, "Invalid workspace");
    workspace = await Workspace.findById(workspaceId);
    const role = roleOf(workspace, req.user._id);
    if (!role) throw new HttpError(403, "You are not part of this workspace");
    if (role === "guest") throw new HttpError(403, "Guests cannot create channels");
    if (!others.every((id) => roleOf(workspace, id))) {
      throw new HttpError(400, "Add people to the workspace before adding them to a channel.");
    }
  } else if (others.length) {
    const allowed = await User.countDocuments({
      _id: { $in: others },
      blockedUsers: { $ne: req.user._id },
    });
    if (allowed !== others.length) throw new HttpError(400, "Some of these people cannot be added.");
  }

  const channel = await Conversation.create({
    name: slug,
    topic: text(topic, 200, "Topic"),
    description: text(description, 500, "Description"),
    visibility,
    workspace: workspace?._id || null,
    isGroupChat: true,
    isChannel: true,
    members: [req.user._id, ...others],
    admin: req.user._id,
    admins: [req.user._id],
  }).catch(nameTaken);

  joinUsersToConversationRoom(channel.members, channel._id);
  await emitConversationToMembers(channel._id, "conversationAdded");
  await notifyMany(
    others.map((recipient) => ({
      recipient,
      type: "channelInvite",
      content: `${req.user.username} added you to #${slug}.`,
      relatedEntity: channel._id,
      relatedUser: req.user._id,
    })),
  );

  res.status(201).json(await loadConversationForUser(channel._id, req.user._id));
};

// GET /api/channels/browse?workspace=<id>&q=
exports.browseChannels = async (req, res) => {
  const filter = {
    isChannel: true,
    workspace: null,
    archivedAt: null,
    $or: [{ visibility: "public" }, { members: req.user._id }],
  };
  if (req.query.workspace) {
    if (!isValidObjectId(req.query.workspace)) throw new HttpError(400, "Invalid workspace");
    const role = await loadWorkspaceRole(req.query.workspace, req.user._id);
    if (!role) throw new HttpError(403, "You are not part of this workspace");
    filter.workspace = req.query.workspace;
    // Guests only see the channels they were added to.
    if (role === "guest") filter.$or = [{ members: req.user._id }];
  }
  const q = normalizeChannelName(req.query.q);
  if (q) filter.name = new RegExp(escapeRegex(q), "i");

  const channels = await Conversation.find(filter)
    .select("name topic description visibility members")
    .sort({ name: 1 })
    .limit(200)
    .lean();

  res.json(
    channels.map(({ members, ...channel }) => ({
      ...channel,
      memberCount: members.length,
      isMember: members.some((m) => idOf(m) === idOf(req.user._id)),
    })),
  );
};

// POST /api/channels/:channelId/join
exports.joinChannel = async (req, res) => {
  const channel = await findChannel(req.params.channelId);
  if (!isMember(channel, req.user._id)) {
    // Private channels look the same as missing ones to outsiders.
    if (channel.visibility !== "public") throw new HttpError(404, "Channel not found");
    if (channel.archivedAt) throw new HttpError(403, "This channel is archived");
    if (channel.workspace) {
      const role = await loadWorkspaceRole(channel.workspace, req.user._id);
      if (!role || role === "guest") throw new HttpError(404, "Channel not found");
    }
    await addMemberToChannel(channel, req.user._id);
  }
  res.json(await loadConversationForUser(channel._id, req.user._id));
};

// PUT /api/channels/:channelId { name?, topic?, description?, visibility?, onlyAdminsCanPost? }
exports.updateChannel = async (req, res) => {
  const channel = await findManagedChannel(req);
  const { name, topic, description, visibility, onlyAdminsCanPost } = req.body || {};

  if (name !== undefined) {
    const slug = normalizeChannelName(name);
    if (!slug) throw new HttpError(400, "Invalid channel name");
    channel.name = slug;
  }
  if (topic !== undefined) channel.topic = text(topic, 200, "Topic");
  if (description !== undefined) channel.description = text(description, 500, "Description");
  if (visibility !== undefined) {
    if (!["public", "private"].includes(visibility)) throw new HttpError(400, "Invalid visibility");
    channel.visibility = visibility;
  }
  if (typeof onlyAdminsCanPost === "boolean") channel.onlyAdminsCanPost = onlyAdminsCanPost;
  await channel.save().catch(nameTaken);

  await emitConversationToMembers(channel._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(channel._id, req.user._id));
};

// PUT /api/channels/:channelId/archive { archived }
exports.archiveChannel = async (req, res) => {
  const channel = await findManagedChannel(req);
  channel.archivedAt = req.body?.archived === false ? null : new Date();
  await channel.save();
  await emitConversationToMembers(channel._id, "groupDetailsUpdated");
  res.json(await loadConversationForUser(channel._id, req.user._id));
};

exports.listWebhooks = async (req, res) => {
  const channel = await findManagedChannel(req);
  res.json(
    await Webhook.find({ conversation: channel._id })
      .select("name direction targetUrl events createdAt lastUsedAt createdBy")
      .populate("createdBy", "username")
      .sort({ createdAt: -1 }),
  );
};

exports.createWebhook = async (req, res) => {
  const channel = await findManagedChannel(req);
  const name = text(req.body?.name ?? "", 50, "Name");
  if (!name) throw new HttpError(400, "Give the webhook a name.");
  if ((await Webhook.countDocuments({ conversation: channel._id })) >= MAX_WEBHOOKS) {
    throw new HttpError(400, `A channel can have at most ${MAX_WEBHOOKS} webhooks.`);
  }

  const direction = req.body?.direction === "outgoing" ? "outgoing" : "incoming";
  if (direction === "outgoing") {
    const rawUrl = typeof req.body?.targetUrl === "string" ? req.body.targetUrl.trim() : "";
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new HttpError(400, "Provide a valid http(s) target URL for outgoing webhook.");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new HttpError(400, "Webhook target URL must use http or https.");
    }
    const secret =
      typeof req.body?.secret === "string" && req.body.secret.trim()
        ? req.body.secret.trim().slice(0, 128)
        : crypto.randomBytes(20).toString("hex");
    const hook = await Webhook.create({
      conversation: channel._id,
      name,
      direction: "outgoing",
      targetUrl: parsed.toString(),
      secret,
      events: ["message.created"],
      createdBy: req.user._id,
    });
    return res.status(201).json({
      _id: hook._id,
      name: hook.name,
      direction: "outgoing",
      targetUrl: hook.targetUrl,
      secret,
    });
  }

  const token = crypto.randomBytes(24).toString("base64url");
  const hook = await Webhook.create({
    conversation: channel._id,
    name,
    direction: "incoming",
    tokenHash: hashToken(token),
    createdBy: req.user._id,
  });
  // The token is returned only here.
  res.status(201).json({ _id: hook._id, name: hook.name, direction: "incoming", path: `/hooks/${token}` });
};

exports.deleteWebhook = async (req, res) => {
  const channel = await findManagedChannel(req);
  if (!isValidObjectId(req.params.webhookId)) throw new HttpError(400, "Invalid webhook ID");
  const removed = await Webhook.findOneAndDelete({
    _id: req.params.webhookId,
    conversation: channel._id,
  });
  if (!removed) throw new HttpError(404, "Webhook not found");
  res.json({ _id: removed._id });
};

// POST /api/hooks/:token { text } — no login; the secret URL is the credential.
exports.receiveWebhook = async (req, res) => {
  const hook = await Webhook.findOne({ tokenHash: hashToken(String(req.params.token)) });
  if (!hook) return res.status(404).json({ message: "Unknown webhook" });

  const content = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!content || content.length > 5000) {
    return res.status(400).json({ message: "Send JSON like { \"text\": \"Hello\" } (max 5000 characters)." });
  }
  try {
    await createAndBroadcastMessage({
      senderId: hook.createdBy,
      conversationId: hook.conversation,
      // A bot post is new for everyone, including whoever made the webhook.
      fields: { content, type: "text", botName: hook.name, readBy: [], readReceipts: [] },
    });
  } catch (err) {
    if (!err.statusCode) throw err;
    return res.status(err.statusCode).json({ message: err.message });
  }
  await Webhook.updateOne({ _id: hook._id }, { lastUsedAt: new Date() });
  res.json({ ok: true });
};
