const { Queue } = require("bullmq");
const config = require("../config");
const { createRedisConnection, isRedisEnabled } = require("../config/redis");

/**
 * Queue registry.
 *
 *  - notifications : create + push Notification documents
 *  - fileCleanup   : remove orphaned uploads from disk
 *  - maintenance   : repeatable housekeeping jobs
 *
 * `enqueue()` falls back to running the processor inline when Redis is not
 * configured so the app keeps working in simple local setups.
 */
const QUEUE_NAMES = {
  NOTIFICATIONS: "notifications",
  FILE_CLEANUP: "file-cleanup",
  MAINTENANCE: "maintenance",
};

const defaultJobOptions = {
  attempts: 3,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: { age: 3600, count: 1000 },
  removeOnFail: { age: 24 * 3600, count: 1000 },
};

const queues = new Map();
let producerConnection = null;

const getQueue = (name) => {
  if (!isRedisEnabled()) return null;
  if (!producerConnection) {
    producerConnection = createRedisConnection("queue-producer");
  }
  if (!queues.has(name)) {
    queues.set(
      name,
      new Queue(name, {
        connection: producerConnection,
        prefix: config.redis.keyPrefix,
        defaultJobOptions,
        skipVersionCheck: true,
      }),
    );
  }
  return queues.get(name);
};

// Processors are registered by the workers module so queue code stays free of
// circular imports (workers -> models/sockets -> queues).
const inlineProcessors = new Map();
const registerInlineProcessor = (queueName, processor) => {
  inlineProcessors.set(queueName, processor);
};

// Without Redis, delayed jobs are plain timers (lost if the server restarts).
const inlineTimers = new Map();

const enqueue = async (queueName, jobName, data, opts = {}) => {
  const queue = getQueue(queueName);

  if (queue) {
    try {
      return await queue.add(jobName, data, opts);
    } catch (err) {
      console.error(
        `[queue:${queueName}] Failed to enqueue "${jobName}", running inline:`,
        err.message,
      );
    }
  }

  const processor = inlineProcessors.get(queueName);
  if (processor) {
    const run = () => {
      if (opts.jobId) inlineTimers.delete(`${queueName}:${opts.jobId}`);
      Promise.resolve(processor({ name: jobName, data })).catch((err) =>
        console.error(`[inline:${queueName}] "${jobName}" failed:`, err.message),
      );
    };
    // Fire-and-forget so API/socket handlers never wait on side effects.
    const timer = setTimeout(run, opts.delay || 0);
    timer.unref?.();
    if (opts.jobId) inlineTimers.set(`${queueName}:${opts.jobId}`, timer);
  }
  return null;
};

// Cancels delayed jobs (e.g. a meeting reminder after the meeting is cancelled).
const removeJobs = async (queueName, jobIds) => {
  const queue = getQueue(queueName);
  await Promise.all(
    jobIds.map(async (jobId) => {
      const timer = inlineTimers.get(`${queueName}:${jobId}`);
      if (timer) {
        clearTimeout(timer);
        inlineTimers.delete(`${queueName}:${jobId}`);
      }
      if (queue) {
        const job = await queue.getJob(jobId);
        if (job) await job.remove().catch(() => {});
      }
    }),
  );
};

const getQueueStats = async () => {
  if (!isRedisEnabled()) return { enabled: false };
  const stats = { enabled: true, queues: {} };
  for (const name of Object.values(QUEUE_NAMES)) {
    const queue = getQueue(name);
    stats.queues[name] = await queue.getJobCounts(
      "waiting",
      "active",
      "delayed",
      "failed",
      "completed",
    );
  }
  return stats;
};

const closeQueues = async () => {
  await Promise.allSettled([...queues.values()].map((q) => q.close()));
  if (producerConnection) await producerConnection.quit().catch(() => {});
};

module.exports = {
  QUEUE_NAMES,
  getQueue,
  enqueue,
  removeJobs,
  registerInlineProcessor,
  getQueueStats,
  closeQueues,
};
