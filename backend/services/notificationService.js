const { enqueue, removeJobs, QUEUE_NAMES } = require("../queues");

/**
 * Producer helpers. Controllers and socket handlers call these instead of
 * creating Notification documents themselves; the worker persists the
 * notification and pushes `newNotification` over socket.io.
 */
// Pass { delay, jobId } to schedule it for later (e.g. a meeting reminder).
const notify = (notification, options) =>
  enqueue(QUEUE_NAMES.NOTIFICATIONS, "create-notification", notification, options);

const cancelScheduledNotifications = (jobIds) =>
  removeJobs(QUEUE_NAMES.NOTIFICATIONS, jobIds);

const notifyMany = (notifications) =>
  Promise.all(notifications.map((n) => notify(n)));

module.exports = { notify, notifyMany, cancelScheduledNotifications };
