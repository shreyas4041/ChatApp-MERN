const ScheduledMessage = require("../models/ScheduledMessage");
const Message = require("../models/Message");
const Conversation = require("../models/Conversation");
const { createAndBroadcastMessage } = require("./messageService");
const { scheduleFileCleanup } = require("./fileCleanupService");
const { emitToUsers } = require("../socketSetup");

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
    .select("_id conversation fileUrl")
    .limit(100);

  if (!expired.length) return;

  const ids = expired.map((m) => m._id);
  const files = expired.map((m) => m.fileUrl).filter(Boolean);
  await Message.deleteMany({ _id: { $in: ids } });
  if (files.length) scheduleFileCleanup(files);

  const byConv = new Map();
  expired.forEach((m) => {
    const cid = String(m.conversation);
    if (!byConv.has(cid)) byConv.set(cid, []);
    byConv.get(cid).push(String(m._id));
  });

  for (const [cid, msgIds] of byConv.entries()) {
    const conv = await Conversation.findById(cid).select("members lastMessage");
    if (!conv) continue;
    const latest = await Message.findOne({ conversation: conv._id })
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

const runSchedulerTick = async () => {
  if (running) return;
  running = true;
  try {
    await dispatchScheduledMessages();
    await purgeExpiredMessages();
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
