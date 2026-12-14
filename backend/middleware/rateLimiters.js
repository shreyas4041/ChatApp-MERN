const rateLimit = require("express-rate-limit");
const { logSecurityEvent } = require("./securityLogger");

const createLimiter = ({ windowMs, max, message, keyPrefix }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, _next, options) => {
      logSecurityEvent(
        "rate_limit_triggered",
        {
          keyPrefix,
          limit: options.limit,
          windowMs: options.windowMs,
        },
        req,
      );

      res.status(options.statusCode).json({
        message,
      });
    },
  });

const apiLimiter = createLimiter({
  keyPrefix: "api",
  windowMs: 15 * 60 * 1000,
  max: 1500, // channels, threads and stories make a normal session chattier
  message: "Too many requests, please try again later.",
});

const authLimiter = createLimiter({
  keyPrefix: "auth",
  windowMs: 15 * 60 * 1000,
  // Raised only by the end-to-end tests, which sign up many people at once.
  max: Number(process.env.AUTH_RATE_LIMIT) || 10,
  message: "Too many authentication attempts, please try again later.",
});

const uploadLimiter = createLimiter({
  keyPrefix: "upload",
  windowMs: 15 * 60 * 1000,
  max: 100, // several files can be sent at once
  message: "Too many upload attempts, please try again later.",
});

const friendRequestLimiter = createLimiter({
  keyPrefix: "friend_request",
  windowMs: 10 * 60 * 1000,
  max: Number(process.env.FRIEND_RATE_LIMIT) || 25, // raised by the end-to-end tests
  message: "Too many friend request actions, please try again later.",
});

const messageMutationLimiter = createLimiter({
  keyPrefix: "message_mutation",
  windowMs: 10 * 60 * 1000,
  max: 120,
  message: "Too many message actions, please slow down.",
});

// Incoming webhooks have no login, so they get their own limit.
const webhookLimiter = createLimiter({
  keyPrefix: "webhook",
  windowMs: 60 * 1000,
  max: 30,
  message: "Too many webhook requests, please slow down.",
});

const profileUpdateLimiter = createLimiter({
  keyPrefix: "profile_update",
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.PROFILE_RATE_LIMIT) || 20, // raised by the end-to-end tests
  message: "Too many profile updates, please try again later.",
});

module.exports = {
  apiLimiter,
  authLimiter,
  uploadLimiter,
  friendRequestLimiter,
  messageMutationLimiter,
  profileUpdateLimiter,
  webhookLimiter,
};
