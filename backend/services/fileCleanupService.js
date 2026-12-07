const { enqueue, QUEUE_NAMES } = require("../queues");

// Accepts a single URL or an array of "/uploads/..." paths.
const scheduleFileCleanup = (fileUrls) => {
  const urls = [].concat(fileUrls || []).filter(Boolean);
  if (urls.length === 0) return Promise.resolve();
  return enqueue(QUEUE_NAMES.FILE_CLEANUP, "delete-files", { fileUrls: urls });
};

module.exports = { scheduleFileCleanup };
