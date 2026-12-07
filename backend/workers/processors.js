const fs = require("fs/promises");
const path = require("path");
const Notification = require("../models/Notification");
const Message = require("../models/Message");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const Recording = require("../models/Recording");
const config = require("../config");
const { getIo } = require("../socketSetup");
const { sendPushToUser } = require("../services/pushService");
const presence = require("../socket/presence");
const Story = require("../models/Story");
const Workspace = require("../models/Workspace");
const { isInDnd } = require("../utils/dnd");

const UPLOADS_ROOT = path.resolve(__dirname, "../uploads");
const PROTECTED_FILES = new Set(["default.jpg"]);

const processNotification = async (job) => {
  const { recipient, type, content, relatedEntity, relatedUser } = job.data;
  const notification = await Notification.create({
    recipient,
    type,
    content,
    relatedEntity,
    relatedUser,
  });

  // Do not disturb: keep the notification, but without sound or push.
  const user = await User.findById(recipient).select("privacy").lean();
  const silent = isInDnd(user);

  try {
    getIo()
      .to(String(recipient))
      .emit("newNotification", { ...notification.toObject(), silent });
  } catch (err) {
    // Socket server not ready: notification is still stored for later fetch.
    console.warn("[notifications] Could not emit newNotification:", err.message);
  }

  // Send Web Push when user is offline or subscribed on a backgrounded device.
  if (!silent && !presence.isOnline(String(recipient))) {
    await sendPushToUser(recipient, {
      title: config.appName,
      body: content,
      type,
      relatedEntity: relatedEntity ? String(relatedEntity) : null,
    });
  }
  return notification._id.toString();
};

const resolveUploadPath = (fileUrl) => {
  if (typeof fileUrl !== "string" || !fileUrl.startsWith("/uploads/")) return null;
  const absolute = path.resolve(UPLOADS_ROOT, `.${fileUrl.slice("/uploads".length)}`);
  // Never delete outside the uploads directory or the protected defaults.
  if (!absolute.startsWith(UPLOADS_ROOT + path.sep)) return null;
  if (PROTECTED_FILES.has(path.basename(absolute))) return null;
  return absolute;
};

const isFileStillReferenced = async (fileUrl) => {
  const found = await Promise.all([
    Message.exists({ fileUrl }),
    User.exists({ avatar: fileUrl }),
    Conversation.exists({ groupAvatar: fileUrl }),
    Recording.exists({ fileUrl }),
    Story.exists({ mediaUrl: fileUrl }),
    Workspace.exists({ "emojis.url": fileUrl }),
  ]);
  return found.some(Boolean);
};

const processFileCleanup = async (job) => {
  let removed = 0;
  for (const fileUrl of job.data.fileUrls || []) {
    const absolute = resolveUploadPath(fileUrl);
    if (!absolute) continue;
    if (await isFileStillReferenced(fileUrl)) continue; // e.g. forwarded copy

    try {
      await fs.unlink(absolute);
      removed += 1;
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
  }
  return { removed };
};

const processMaintenance = async (job) => {
  if (job.name === "purge-old-notifications") {
    const cutoff = new Date(
      Date.now() - config.queues.notificationRetentionDays * 24 * 3600 * 1000,
    );
    const result = await Notification.deleteMany({
      isRead: true,
      createdAt: { $lt: cutoff },
    });
    return { deleted: result.deletedCount };
  }
  return null;
};

module.exports = {
  processNotification,
  processFileCleanup,
  processMaintenance,
  resolveUploadPath,
};
