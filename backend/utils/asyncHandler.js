/**
 * Express 4 does not catch rejected promises from async handlers.
 * Wrapping every controller makes sure errors reach the error middleware
 * instead of becoming unhandled rejections that crash the process.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const wrapController = (controller) =>
  Object.fromEntries(
    Object.entries(controller).map(([name, handler]) => [
      name,
      typeof handler === "function" ? asyncHandler(handler) : handler,
    ]),
  );

module.exports = { asyncHandler, wrapController };
