const IORedis = require("ioredis");
const config = require("./index");

/**
 * BullMQ needs dedicated connections with `maxRetriesPerRequest: null`.
 * Queue producers and workers must not share the same connection instance.
 */
const isRedisEnabled = () => Boolean(config.redis.url);

const createRedisConnection = (label = "redis") => {
  if (!isRedisEnabled()) return null;

  const connection = new IORedis(config.redis.url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

  connection.on("error", (err) => {
    console.error(`[${label}] Redis error:`, err.message);
  });
  connection.on("ready", () => {
    console.log(`[${label}] Redis connection ready`);
  });

  return connection;
};

module.exports = { isRedisEnabled, createRedisConnection };
