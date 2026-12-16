const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const ScheduledMessage = require("../models/ScheduledMessage");
const { emitToUsers } = require("../socketSetup");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const {
  populateMessageQuery,
  createAndBroadcastMessage,
  refreshThread,
} = require("../services/messageService");
const MessageReminder = require("../models/MessageReminder");
const { isValidReaction } = require("../utils/emoji");
const { fetchLinkPreview } = require("../services/linkPreviewService");
const { SENDER_FIELDS, idOf, isGroupAdmin } = require("../utils/conversationService");
const { isValidObjectId, isNonEmptyString } = require("../utils/validation");
const { translateText } = require("../services/translationService");
const { isPollClosed, toggleChoice, myAnonymousVotes, voteAnonymously } = require("../services/pollService");
const { PAGE_SIZE, searchConditions } = require("../utils/messageSearch");

const CURATED_GIFS = [
  { id: "gif-wave", title: "Wave Hello", url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN3h4cDZ3cXJ0ZTRxYXoxY3Q3a3Z2M3p3M3h4cDZ3cXJ0ZTRxYXoxJmVwPXYxX2dpZnNfc2VhcmNoJmN0PWc/3o7abB06u9bNzA8lu8/giphy.gif", previewText: "👋 Hello!" },
  { id: "gif-clap", title: "Clap Applause", url: "https://media.giphy.com/media/26gsjCZpPolPr3sBy/giphy.gif", previewText: "👏 Bravo!" },
  { id: "gif-thumbs", title: "Thumbs Up", url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif", previewText: "👍 Nice!" },
  { id: "gif-party", title: "Party Celebrate", url: "https://media.giphy.com/media/26tOZ42Mg6pbTUPHW/giphy.gif", previewText: "🎉 Party!" },
  { id: "gif-laugh", title: "Laugh Haha", url: "https://media.giphy.com/media/10JhviFuU2gWD6/giphy.gif", previewText: "😂 Haha!" },
  { id: "gif-heart", title: "Love Heart", url: "https://media.giphy.com/media/l4pTdcifPZLpDjL1e/giphy.gif", previewText: "❤️ Love!" },
  { id: "gif-fire", title: "Fire Awesome", url: "https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif", previewText: "🔥 Fire!" },
  { id: "gif-coffee", title: "Coffee Morning", url: "https://media.giphy.com/media/oZEBLugoTthxS/giphy.gif", previewText: "☕ Coffee" },
];

const CURATED_STICKERS = [
  { id: "stk-hi", label: "Hi!", emoji: "👋", bg: "#6366f1", text: "HEY!" },
  { id: "stk-ok", label: "OK", emoji: "👌", bg: "#10b981", text: "GOT IT" },
  { id: "stk-love", label: "Love", emoji: "💖", bg: "#f43f5e", text: "LOVE IT" },
  { id: "stk-gg", label: "GG", emoji: "🏆", bg: "#f59e0b", text: "NICE ONE" },
  { id: "stk-lol", label: "LOL", emoji: "🤣", bg: "#0ea5e9", text: "HAHAHA" },
  { id: "stk-thanks", label: "Thanks", emoji: "🙏", bg: "#8b5cf6", text: "THANKS!" },
  { id: "stk-rocket", label: "Ship it", emoji: "🚀", bg: "#ec4899", text: "LET'S GO" },
  { id: "stk-brb", label: "BRB", emoji: "⏳", bg: "#64748b", text: "BE RIGHT BACK" },
];

const populateMessage = (query) => populateMessageQuery(query);

const getAccessibleMessage = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) {
    res.status(400).json({ message: "Invalid message ID" });
    return null;
  }

  const message = await Message.findById(messageId);
  if (!message) {
    res.status(404).json({ message: "Message not found" });
    return null;
  }

  const conversation = await Conversation.findById(message.conversation).select(
    "members isGroupChat admin admins",
  );
  if (
    !conversation ||
    !conversation.members.some((m) => idOf(m) === idOf(req.user._id))
  ) {
    res.status(403).json({ message: "Not a member of this conversation" });
    return null;
  }
  return { message, conversation };
};

const broadcastUpdate = (conversation, updatedMessage) => {
  emitToUsers(conversation.members, "messageUpdated", updatedMessage);
};

exports.deleteMessage = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message, conversation } = access;

  const scope = req.query.scope === "me" ? "me" : "everyone";
  if (scope === "me") {
    await Message.updateOne(
      { _id: message._id },
      { $addToSet: { deletedFor: req.user._id } },
    );
    const fullConv = await Conversation.findById(conversation._id).select("userSettings").lean();
    const { getUserSettings } = require("../utils/conversationService");
    const clearedBefore = getUserSettings(fullConv, req.user._id).clearedBefore;
    const latestQuery = {
      threadRoot: null,
      conversation: conversation._id,
      deletedFor: { $ne: req.user._id },
    };
    if (clearedBefore) latestQuery.timestamp = { $gt: clearedBefore };
    const nextLastMessage = await populateMessageQuery(
      Message.findOne(latestQuery).sort({ timestamp: -1 }),
    );
    emitToUsers([req.user._id], "messageDeleted", {
      messageId: message._id,
      conversationId: conversation._id,
      scope: "me",
      nextLastMessage: nextLastMessage || null,
    });
    return res.status(200).json({
      message: "Message deleted for you",
      scope: "me",
      nextLastMessage: nextLastMessage || null,
    });
  }

  if (idOf(message.sender) !== idOf(req.user._id)) {
    return res
      .status(403)
      .json({ message: "Not authorized to delete this message for everyone" });
  }

  await Message.findByIdAndDelete(message._id);
  if (message.fileUrl) scheduleFileCleanup(message.fileUrl);

  if (message.threadRoot) {
    const thread = await refreshThread(message.threadRoot);
    emitToUsers(conversation.members, "threadUpdated", {
      conversationId: conversation._id,
      rootId: message.threadRoot,
      deletedId: message._id,
      ...thread,
    });
    return res.status(200).json({ message: "Message deleted successfully", scope: "everyone" });
  }
  if (message.replyCount > 0) {
    const replies = await Message.find({ threadRoot: message._id }).select("fileUrl");
    await Message.deleteMany({ threadRoot: message._id });
    scheduleFileCleanup(replies.map((r) => r.fileUrl).filter(Boolean));
  }

  const lastMessage = await populateMessageQuery(
    Message.findOne({ conversation: conversation._id, threadRoot: null }).sort({ timestamp: -1 }),
  );
  await Conversation.updateOne(
    { _id: conversation._id },
    { lastMessage: lastMessage ? lastMessage._id : null },
  );

  emitToUsers(conversation.members, "messageDeleted", {
    messageId: message._id,
    conversationId: conversation._id,
    scope: "everyone",
    nextLastMessage: lastMessage || null,
  });

  res.status(200).json({
    message: "Message deleted successfully",
    scope: "everyone",
    nextLastMessage: lastMessage || null,
  });
};

exports.updateMessage = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message, conversation } = access;

  if (idOf(message.sender) !== idOf(req.user._id)) {
    return res
      .status(403)
      .json({ message: "Not authorized to edit this message" });
  }
  if (message.type !== "text") {
    return res.status(400).json({ message: "Only text messages can be edited" });
  }

  const content = req.body?.content;
  if (typeof content !== "string" || !content.trim()) {
    return res.status(400).json({ message: "Message content is required" });
  }
  if (content.length > 5000) {
    return res.status(400).json({ message: "Message is too long" });
  }

  message.content = content;
  message.isEdited = true;
  message.editedAt = new Date();
  await message.save();

  const updatedMessage = await populateMessage(Message.findById(message._id));
  broadcastUpdate(conversation, updatedMessage);
  res.json(updatedMessage);
};

exports.addReaction = async (req, res) => {
  const { emoji } = req.body || {};
  if (!isValidReaction(emoji)) {
    return res.status(400).json({ message: "Invalid emoji" });
  }

  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message, conversation } = access;

  message.reactions = message.reactions.filter(
    (r) => idOf(r.user) !== idOf(req.user._id),
  );
  message.reactions.push({ user: req.user._id, emoji });
  await message.save();

  const updatedMessage = await populateMessage(Message.findById(message._id));
  broadcastUpdate(conversation, updatedMessage);
  res.json(updatedMessage);
};

exports.removeReaction = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message, conversation } = access;

  message.reactions = message.reactions.filter(
    (r) => idOf(r.user) !== idOf(req.user._id),
  );
  await message.save();

  const updatedMessage = await populateMessage(Message.findById(message._id));
  broadcastUpdate(conversation, updatedMessage);
  res.json(updatedMessage);
};

// GET /api/messages/search?q=
exports.searchAllMessages = async (req, res) => {
  const conditions = searchConditions(req.query);
  if (!conditions) return res.json([]);

  const myConvs = await Conversation.find({ members: req.user._id }).select("_id");
  const convIds = myConvs.map((c) => c._id);
  if (!convIds.length) return res.json([]);

  const results = await populateMessage(
    Message.find({
      conversation: { $in: convIds },
      deletedFor: { $ne: req.user._id },
      $and: conditions,
    })
      .sort({ timestamp: -1 })
      .limit(PAGE_SIZE),
  ).lean();

  res.json(results);
};

// POST /api/messages/:messageId/star
exports.toggleStarMessage = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message } = access;

  const uid = idOf(req.user._id);
  const already = (message.starredBy || []).some((id) => idOf(id) === uid);
  const updated = await populateMessage(
    Message.findByIdAndUpdate(
      message._id,
      already
        ? { $pull: { starredBy: req.user._id } }
        : { $addToSet: { starredBy: req.user._id } },
      { new: true },
    ),
  );
  res.json(updated);
};

// GET /api/messages/starred?conversationId=
exports.getStarredMessages = async (req, res) => {
  const now = new Date();
  const filter = {
    starredBy: req.user._id,
    deletedFor: { $ne: req.user._id },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  };
  if (req.query.conversationId && isValidObjectId(req.query.conversationId)) {
    filter.conversation = req.query.conversationId;
  } else {
    const myConvs = await Conversation.find({ members: req.user._id }).select("_id");
    filter.conversation = { $in: myConvs.map((c) => c._id) };
  }

  const messages = await populateMessage(
    Message.find(filter).sort({ timestamp: -1 }).limit(100),
  ).lean();
  res.json(messages);
};

// POST /api/messages/poll
exports.createPoll = async (req, res) => {
  const { conversationId, question, options, allowMultiple = false, anonymous = false, closesAt, replyTo } =
    req.body || {};
  if (!isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Valid conversationId is required." });
  }
  if (!isNonEmptyString(question) || question.trim().length > 300) {
    return res.status(400).json({ message: "Poll question is required (max 300 chars)." });
  }
  if (!Array.isArray(options) || options.length < 2 || options.length > 10) {
    return res.status(400).json({ message: "Provide between 2 and 10 poll options." });
  }

  const cleanOptions = options
    .map((o) => (typeof o === "string" ? o.trim() : ""))
    .filter(Boolean)
    .slice(0, 10);
  if (cleanOptions.length < 2) {
    return res.status(400).json({ message: "At least 2 non-empty options are required." });
  }

  let endsAt = null;
  if (closesAt) {
    endsAt = new Date(closesAt);
    const ahead = endsAt.getTime() - Date.now();
    if (!(ahead > 0 && ahead <= 90 * 24 * 3600 * 1000)) {
      return res.status(400).json({ message: "Pick an end time in the next 90 days." });
    }
  }

  const populated = await createAndBroadcastMessage({
    senderId: req.user._id,
    conversationId,
    fields: {
      type: "poll",
      content: question.trim(),
      replyTo,
      poll: {
        question: question.trim(),
        allowMultiple: Boolean(allowMultiple),
        closed: false,
        anonymous: Boolean(anonymous),
        closesAt: endsAt,
        options: cleanOptions.map((text) => ({ text: text.slice(0, 120), votes: [] })),
      },
    },
  });

  res.status(201).json(populated);
};

// POST /api/messages/:messageId/poll/vote
exports.votePoll = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message, conversation } = access;

  if (message.type !== "poll" || !message.poll) {
    return res.status(400).json({ message: "This message is not a poll." });
  }
  if (isPollClosed(message.poll)) {
    return res.status(400).json({ message: "This poll is closed." });
  }

  const optionId = String(req.body?.optionId || "");
  const option = message.poll.options.find((o) => String(o._id) === optionId);
  if (!option) return res.status(404).json({ message: "Poll option not found." });

  const uid = idOf(req.user._id);
  let myVotes = null;
  if (message.poll.anonymous) {
    myVotes = await voteAnonymously(message, req.user._id, optionId);
  } else {
    const current = message.poll.options
      .filter((o) => o.votes.some((v) => idOf(v) === uid))
      .map((o) => String(o._id));
    const next = toggleChoice(current, optionId, message.poll.allowMultiple);
    message.poll.options.forEach((o) => {
      o.votes = o.votes.filter((v) => idOf(v) !== uid);
      if (next.includes(String(o._id))) o.votes.push(req.user._id);
      o.voteCount = o.votes.length;
    });
  }

  await message.save();
  const updated = await populateMessage(Message.findById(message._id));
  broadcastUpdate(conversation, updated);
  // Only the voter learns their own anonymous choice.
  res.json(myVotes ? { ...updated.toObject(), myVotes } : updated);
};

// GET /api/messages/:messageId/poll/my-vote  (anonymous polls)
exports.getMyPollVote = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  res.json({ myVotes: await myAnonymousVotes(access.message._id, req.user._id) });
};

// POST /api/messages/:messageId/poll/close
exports.closePoll = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const { message, conversation } = access;

  if (message.type !== "poll" || !message.poll) {
    return res.status(400).json({ message: "This message is not a poll." });
  }
  const canClose =
    idOf(message.sender) === idOf(req.user._id) || isGroupAdmin(conversation, req.user._id);
  if (!canClose) {
    return res.status(403).json({ message: "Only the poll creator or an admin can close this poll." });
  }

  message.poll.closed = true;
  await message.save();
  const updated = await populateMessage(Message.findById(message._id));
  broadcastUpdate(conversation, updated);
  res.json(updated);
};

// POST /api/messages/scheduled
exports.scheduleMessage = async (req, res) => {
  const { conversationId, content, scheduledFor, type = "text", replyTo, location, sharedContact } =
    req.body || {};

  if (!isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Valid conversationId is required." });
  }
  const conv = await Conversation.findById(conversationId);
  if (!conv || !conv.members.some((m) => idOf(m) === idOf(req.user._id))) {
    return res.status(403).json({ message: "Not a member of this conversation." });
  }
  if (conv.isGroupChat && conv.onlyAdminsCanPost && !isGroupAdmin(conv, req.user._id)) {
    return res.status(403).json({ message: "Only group admins can send messages in this group." });
  }

  const when = new Date(scheduledFor);
  if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now() + 5000) {
    return res.status(400).json({ message: "Pick a scheduled time at least 5 seconds in the future." });
  }
  if (when.getTime() > Date.now() + 90 * 24 * 3600 * 1000) {
    return res.status(400).json({ message: "Messages can be scheduled up to 90 days ahead." });
  }
  if (type === "text" && !isNonEmptyString(content)) {
    return res.status(400).json({ message: "Message content is required." });
  }

  const doc = await ScheduledMessage.create({
    sender: req.user._id,
    conversation: conversationId,
    content: typeof content === "string" ? content.trim().slice(0, 5000) : "",
    type: ["text", "gif", "sticker", "location", "contact"].includes(type) ? type : "text",
    replyTo: isValidObjectId(replyTo) ? replyTo : null,
    location,
    sharedContact,
    scheduledFor: when,
  });

  res.status(201).json(doc);
};

// GET /api/messages/scheduled
exports.listScheduledMessages = async (req, res) => {
  const filter = { sender: req.user._id, status: "pending" };
  if (req.query.conversationId && isValidObjectId(req.query.conversationId)) {
    filter.conversation = req.query.conversationId;
  }
  const items = await ScheduledMessage.find(filter)
    .populate("conversation", "name isGroupChat")
    .sort({ scheduledFor: 1 })
    .limit(50);
  res.json(items);
};

// DELETE /api/messages/scheduled/:scheduledId
exports.cancelScheduledMessage = async (req, res) => {
  const { scheduledId } = req.params;
  if (!isValidObjectId(scheduledId)) {
    return res.status(400).json({ message: "Invalid scheduled message ID." });
  }
  const deleted = await ScheduledMessage.findOneAndUpdate(
    { _id: scheduledId, sender: req.user._id, status: "pending" },
    { $set: { status: "cancelled" } },
    { new: true },
  );
  if (!deleted) return res.status(404).json({ message: "Scheduled message not found." });
  res.json({ message: "Scheduled message cancelled.", _id: deleted._id });
};

// GET /api/messages/link-preview?url=
exports.getLinkPreview = async (req, res) => {
  const url = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (!url) return res.status(400).json({ message: "url query param is required" });
  const preview = await fetchLinkPreview(url);
  if (!preview) return res.status(404).json({ message: "No preview available" });
  res.json(preview);
};

// GET /api/messages/gifs?q=
exports.searchGifsAndStickers = async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  let gifs = CURATED_GIFS;

  if (process.env.GIPHY_API_KEY && q) {
    try {
      const apiUrl = `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(
        process.env.GIPHY_API_KEY,
      )}&q=${encodeURIComponent(q)}&limit=16&rating=pg`;
      const resp = await fetch(apiUrl);
      if (resp.ok) {
        const json = await resp.json();
        gifs = (json.data || []).map((g) => ({
          id: g.id,
          title: g.title || "GIF",
          url: g.images?.fixed_height?.url || g.images?.original?.url,
          previewText: g.title || "GIF",
        }));
      }
    } catch (_err) {
      // Fall back to curated GIFs if Giphy is unreachable.
    }
  } else if (q) {
    const filtered = CURATED_GIFS.filter(
      (g) => g.title.toLowerCase().includes(q) || g.previewText.toLowerCase().includes(q),
    );
    gifs = filtered.length ? filtered : CURATED_GIFS;
  }

  const stickers = q
    ? CURATED_STICKERS.filter(
        (s) => s.label.toLowerCase().includes(q) || s.text.toLowerCase().includes(q),
      )
    : CURATED_STICKERS;

  res.json({ gifs, stickers: stickers.length ? stickers : CURATED_STICKERS });
};

// GET /api/messages/:messageId/thread
exports.getThread = async (req, res) => {
  const access = await getAccessibleMessage(req, res);
  if (!access) return;
  const rootId = access.message.threadRoot || access.message._id;

  const visible = {
    deletedFor: { $ne: req.user._id },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  };
  const [root, replies] = await Promise.all([
    populateMessage(Message.findOne({ _id: rootId, ...visible })).lean(),
    populateMessage(
      Message.find({ threadRoot: rootId, ...visible }).sort({ timestamp: 1 }).limit(500),
    ).lean(),
  ]);
  if (!root) return res.status(404).json({ message: "Thread not found" });
  res.json({ root, replies });
};

// GET /api/messages/activity — my mentions and the threads I take part in.
exports.getActivity = async (req, res) => {
  const me = req.user._id;
  const myConvs = await Conversation.find({ members: me }).select("_id").lean();
  const base = {
    conversation: { $in: myConvs.map((c) => c._id) },
    deletedFor: { $ne: me },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
  };
  const [mentions, threads] = await Promise.all([
    populateMessage(
      Message.find({ ...base, mentions: me, sender: { $ne: me } })
        .sort({ timestamp: -1 })
        .limit(50),
    ).lean(),
    populateMessage(
      Message.find({ ...base, threadParticipants: me, replyCount: { $gt: 0 } })
        .sort({ lastReplyAt: -1 })
        .limit(50),
    ).lean(),
  ]);
  res.json({ mentions, threads });
};

const REMINDER_LIMIT_MS = 365 * 24 * 3600 * 1000;

// POST /api/messages/reminders  { messageId?, conversationId?, remindAt, note? }
exports.createReminder = async (req, res) => {
  const { messageId, conversationId, remindAt, note } = req.body || {};
  const when = new Date(remindAt);
  if (
    !remindAt ||
    Number.isNaN(when.getTime()) ||
    when.getTime() <= Date.now() ||
    when.getTime() > Date.now() + REMINDER_LIMIT_MS
  ) {
    return res.status(400).json({ message: "Pick a time in the future (up to a year)." });
  }

  let message = null;
  if (messageId) {
    if (!isValidObjectId(messageId)) {
      return res.status(400).json({ message: "Invalid message ID" });
    }
    message = await Message.findById(messageId).select("conversation content type");
    if (!message) return res.status(404).json({ message: "Message not found" });
  }
  const targetConversation = message ? message.conversation : conversationId;
  if (!isValidObjectId(targetConversation)) {
    return res.status(400).json({ message: "A conversation is required." });
  }
  if (!(await Conversation.exists({ _id: targetConversation, members: req.user._id }))) {
    return res.status(403).json({ message: "Not a member of this conversation" });
  }

  const cleanNote = typeof note === "string" ? note.trim().slice(0, 200) : "";
  if (!message && !cleanNote) {
    return res.status(400).json({ message: "Say what to remind you about." });
  }
  if ((await MessageReminder.countDocuments({ user: req.user._id, status: "pending" })) >= 100) {
    return res.status(400).json({ message: "You already have 100 reminders waiting." });
  }

  const reminder = await MessageReminder.create({
    user: req.user._id,
    message: message?._id || null,
    conversation: targetConversation,
    remindAt: when,
    note: cleanNote,
  });
  res.status(201).json(reminder);
};

// GET /api/messages/reminders
exports.listReminders = async (req, res) => {
  const reminders = await MessageReminder.find({ user: req.user._id, status: "pending" })
    .populate("message", "content type fileName threadRoot")
    .populate("conversation", "name isGroupChat isChannel")
    .sort({ remindAt: 1 });
  res.json(reminders);
};

// DELETE /api/messages/reminders/:reminderId
exports.cancelReminder = async (req, res) => {
  const { reminderId } = req.params;
  if (!isValidObjectId(reminderId)) {
    return res.status(400).json({ message: "Invalid reminder ID." });
  }
  const reminder = await MessageReminder.findOneAndUpdate(
    { _id: reminderId, user: req.user._id, status: "pending" },
    { $set: { status: "cancelled" } },
  );
  if (!reminder) return res.status(404).json({ message: "Reminder not found." });
  res.json({ _id: reminder._id });
};

// POST /api/messages/:messageId/translate  { targetLang }
exports.translateMessage = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) return res.status(400).json({ message: "Invalid message ID." });

  const message = await Message.findById(messageId).select("content transcript conversation deletedFor");
  if (!message || (message.deletedFor || []).some((id) => idOf(id) === idOf(req.user._id))) {
    return res.status(404).json({ message: "Message not found." });
  }
  const conversation = await Conversation.findOne({
    _id: message.conversation,
    members: req.user._id,
  }).select("_id");
  if (!conversation) return res.status(403).json({ message: "Not authorized." });

  const sourceText = message.content || message.transcript || "";
  if (!sourceText.trim()) {
    return res.status(400).json({ message: "No text content to translate." });
  }
  const result = await translateText(sourceText, req.body?.targetLang || "en");
  res.json({
    messageId: message._id,
    ...result,
  });
};

// PUT /api/messages/:messageId/transcript  { transcript }
exports.saveMessageTranscript = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) return res.status(400).json({ message: "Invalid message ID." });

  const message = await Message.findById(messageId);
  if (!message) return res.status(404).json({ message: "Message not found." });

  const conversation = await Conversation.findOne({
    _id: message.conversation,
    members: req.user._id,
  }).select("_id members");
  if (!conversation) return res.status(403).json({ message: "Not authorized." });

  const transcript = typeof req.body?.transcript === "string" ? req.body.transcript.trim().slice(0, 5000) : "";
  message.transcript = transcript;
  await message.save();

  emitToUsers(conversation.members, "messageTranscriptUpdated", {
    messageId: message._id,
    conversationId: conversation._id,
    transcript,
  });
  res.json({ _id: message._id, transcript });
};

// GET /api/messages/:messageId/info
exports.getMessageInfo = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) return res.status(400).json({ message: "Invalid message ID." });

  const message = await Message.findById(messageId)
    .populate("readBy", "username firstName lastName avatar")
    .populate("readReceipts.user", "username firstName lastName avatar");
  if (!message) return res.status(404).json({ message: "Message not found." });

  const conversation = await Conversation.findOne({
    _id: message.conversation,
    members: req.user._id,
  }).populate("members", "username firstName lastName avatar");
  if (!conversation) return res.status(403).json({ message: "Not authorized." });

  const receiptMap = new Map();
  (message.readReceipts || []).forEach((r) => {
    if (r.user?._id) receiptMap.set(String(r.user._id), r.readAt);
  });

  const senderId = String(message.sender);
  const readByMap = new Map();
  (message.readBy || []).forEach((u) => {
    if (String(u._id) === senderId) return;
    readByMap.set(String(u._id), {
      _id: u._id,
      username: u.username,
      firstName: u.firstName,
      lastName: u.lastName,
      avatar: u.avatar,
      readAt: receiptMap.get(String(u._id)) || null,
    });
  });

  const readBy = [...readByMap.values()];
  const unreadBy = (conversation.members || [])
    .filter((m) => String(m._id) !== senderId && !readByMap.has(String(m._id)))
    .map((m) => ({
      _id: m._id,
      username: m.username,
      firstName: m.firstName,
      lastName: m.lastName,
      avatar: m.avatar,
    }));

  res.json({ messageId: message._id, readBy, unreadBy });
};
