const { Worker } = require("bullmq");
const config = require("../config");
const { createRedisConnection, isRedisEnabled } = require("../config/redis");
const { QUEUE_NAMES, getQueue, registerInlineProcessor } = require("../queues");
const {
  processNotification,
  processFileCleanup,
  processMaintenance,
} = require("./processors");

const processors = {
  [QUEUE_NAMES.NOTIFICATIONS]: processNotification,
  [QUEUE_NAMES.FILE_CLEANUP]: processFileCleanup,
  [QUEUE_NAMES.MAINTENANCE]: processMaintenance,
};

const concurrency = {
  [QUEUE_NAMES.NOTIFICATIONS]: 10,
  [QUEUE_NAMES.FILE_CLEANUP]: 2,
  [QUEUE_NAMES.MAINTENANCE]: 1,
};

const workers = [];
let workerConnection = null;

const startWorkers = async () => {
  // Inline fallbacks are always registered so a Redis outage at enqueue time
  // still results in the work being done.
  Object.entries(processors).forEach(([queueName, processor]) =>
    registerInlineProcessor(queueName, processor),
  );

  if (!isRedisEnabled()) {
    console.log("[queues] REDIS_URL not set: jobs will run inline (no BullMQ).");
    return;
  }

  workerConnection = createRedisConnection("queue-worker");

  Object.entries(processors).forEach(([queueName, processor]) => {
    const worker = new Worker(queueName, processor, {
      connection: workerConnection,
      prefix: config.redis.keyPrefix,
      concurrency: concurrency[queueName],
      skipVersionCheck: true,
    });
    worker.on("failed", (job, err) =>
      console.error(
        `[worker:${queueName}] job ${job?.id} (${job?.name}) failed:`,
        err.message,
      ),
    );
    worker.on("error", (err) =>
      console.error(`[worker:${queueName}] error:`, err.message),
    );
    workers.push(worker);
  });

  // Repeatable housekeeping job (idempotent: same jobId/pattern is deduped).
  await getQueue(QUEUE_NAMES.MAINTENANCE).add(
    "purge-old-notifications",
    {},
    {
      repeat: { pattern: "0 3 * * *" }, // every day at 03:00
      jobId: "purge-old-notifications",
    },
  );

  console.log(`[queues] ${workers.length} BullMQ workers started.`);
};

const stopWorkers = async () => {
  await Promise.allSettled(workers.map((w) => w.close()));
  if (workerConnection) await workerConnection.quit().catch(() => { });
};

module.exports = { startWorkers, stopWorkers };
