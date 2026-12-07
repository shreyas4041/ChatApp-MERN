const express = require("express");
const authControllerModule = require("../controllers/authController");
const sessionControllerModule = require("../controllers/sessionController");
const { wrapController } = require("../utils/asyncHandler");
const { register, login, getMe, forgotPassword, resetPassword } =
  wrapController(authControllerModule);
const { listSessions, logout, revokeSession, revokeOtherSessions } =
  wrapController(sessionControllerModule);
const { protect } = require("../middleware/authMiddleware");
const { authLimiter } = require("../middleware/rateLimiters");
const router = express.Router();

router.post("/register", authLimiter, register);
router.post("/login", authLimiter, login);
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password", authLimiter, resetPassword);
router.get("/me", protect, getMe);

// Logged-in devices
router.post("/logout", protect, logout);
router.get("/sessions", protect, listSessions);
router.delete("/sessions/others", protect, revokeOtherSessions);
router.delete("/sessions/:sessionId", protect, revokeSession);

module.exports = router;
