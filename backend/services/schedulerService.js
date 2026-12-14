const ScheduledMessage = require("../models/ScheduledMessage");
const Message = require("../models/Message");
const Conversation = require("../models/Conversation");
const { createAndBroadcastMessage, refreshThread } = require("./messageService");
const MessageReminder = require("../models/MessageReminder");
const Story = require("../models/Story");
const Meeting = require("../models/Meeting");
const { notify } = require("./notificationService");
const { rollRecurringMeeting } = require("./meetingService");
const { scheduleFileCleanup } = require("./fileCleanupService");
const { emitToUsers } = require("../socketSetup");
const { dispatchTaskReminders } = require("./taskService");
const { closeExpiredPolls } = require("./pollService");

let pollTimer = null;
let running = false;

const dispatchScheduledMessages = async () => {
  const now = new Date();
  const due = await ScheduledMessage.find({
    status: "pending",
    scheduledFor: { $lte: now },
  })
    .sort({ scheduledFor: 1 })
    .limit(25);

  for (const item of due) {
    // Atomic claim so concurrent workers/ticks never double-send.
    const claimed = await ScheduledMessage.findOneAndUpdate(
      { _id: item._id, status: "pending" },
      { $set: { status: "sent" } },
      { new: true },
    );
    if (!claimed) continue;

    try {
      const sent = await createAndBroadcastMessage({
        senderId: claimed.sender,
        conversationId: claimed.conversation,
        fields: {
          content: claimed.content,
          type: claimed.type,
          fileUrl: claimed.fileUrl,
          fileName: claimed.fileName,
          replyTo: claimed.replyTo,
          location: claimed.location,
          sharedContact: claimed.sharedContact,
        },
      });
      await ScheduledMessage.updateOne(
        { _id: claimed._id },
        { $set: { sentMessageId: sent._id } },
      );
    } catch (err) {
      await ScheduledMessage.updateOne(
        { _id: claimed._id },
        { $set: { status: "failed", error: err.message } },
      );
    }
  }
};

const purgeExpiredMessages = async () => {
  const now = new Date();
  const expired = await Message.find({
    expiresAt: { $ne: null, $lte: now },
  })
    .select("_id conversation fileUrl threadRoot")
    .limit(100);

  if (!expired.length) return;

  const ids = expired.map((m) => m._id);
  const files = expired.map((m) => m.fileUrl).filter(Boolean);
  await Message.deleteMany({ $or: [{ _id: { $in: ids } }, { threadRoot: { $in: ids } }] });
  if (files.length) scheduleFileCleanup(files);
  const roots = [...new Set(expired.filter((m) => m.threadRoot).map((m) => String(m.threadRoot)))];
  await Promise.all(roots.map(refreshThread));

  const byConv = new Map();
  expired.forEach((m) => {
    const cid = String(m.conversation);
    if (!byConv.has(cid)) byConv.set(cid, []);
    byConv.get(cid).push(String(m._id));
  });

  for (const [cid, msgIds] of byConv.entries()) {
    const conv = await Conversation.findById(cid).select("members lastMessage");
    if (!conv) continue;
    const latest = await Message.findOne({ conversation: conv._id, threadRoot: null })
      .sort({ timestamp: -1 })
      .select("_id");
    await Conversation.updateOne(
      { _id: conv._id },
      { lastMessage: latest ? latest._id : null },
    );
    msgIds.forEach((messageId) => {
      emitToUsers(conv.members, "messageDeleted", {
        messageId,
        conversationId: conv._id,
        expired: true,
      });
    });
  }
};

const dispatchReminders = async () => {
  const due = await MessageReminder.find({ status: "pending", remindAt: { $lte: new Date() } })
    .populate("message", "content type fileName")
    .limit(50);

  for (const item of due) {
    // Atomic claim, as for scheduled messages.
    const claimed = await MessageReminder.findOneAndUpdate(
      { _id: item._id, status: "pending" },
      { $set: { status: "sent", sentAt: new Date() } },
    );
    if (!claimed) continue;
    const about = item.note || item.message?.content || item.message?.fileName || "a message";
    await notify({
      recipient: String(item.user),
      type: "reminder",
      content: `Reminder: ${about.slice(0, 160)}`,
      relatedEntity: item.conversation,
    });
  }
};

const purgeExpiredStories = async () => {
  const expired = await Story.find({ expiresAt: { $lte: new Date() } })
    .select("_id mediaUrl")
    .limit(100);
  if (!expired.length) return;
  await Story.deleteMany({ _id: { $in: expired.map((s) => s._id) } });
  scheduleFileCleanup(expired.map((s) => s.mediaUrl).filter(Boolean));
};

// A repeating meeting nobody attended moves on to its next date.
const rollMissedMeetings = async () => {
  const missed = await Meeting.find({
    status: "scheduled",
    recurrence: { $in: ["daily", "weekly"] },
    scheduledFor: { $lt: new Date(Date.now() - 2 * 3600 * 1000) },
  }).limit(25);
  for (const meeting of missed) await rollRecurringMeeting(meeting);
};

const runSchedulerTick = async () => {
  if (running) return;
  running = true;
  try {
    await dispatchScheduledMessages();
    await purgeExpiredMessages();
    await dispatchReminders();
    await dispatchTaskReminders();
    await closeExpiredPolls();
    await purgeExpiredStories();
    await rollMissedMeetings();
  } catch (err) {
    console.error("[scheduler] tick error:", err.message);
  } finally {
    running = false;
  }
};

const startMessageScheduler = (intervalMs = 5000) => {
  if (pollTimer) return;
  pollTimer = setInterval(runSchedulerTick, intervalMs);
  pollTimer.unref?.();
};

const stopMessageScheduler = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
};

module.exports = {
  startMessageScheduler,
  stopMessageScheduler,
  runSchedulerTick,
  dispatchScheduledMessages,
  purgeExpiredMessages,
};
