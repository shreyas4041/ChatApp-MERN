const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { requireAdmin } = require("../middleware/adminMiddleware");
const adminController = require("../controllers/adminController");
const { wrapController } = require("../utils/asyncHandler");

const {
  getOverview,
  listUsers,
  suspendAccount,
  banAccount,
  restoreAccount,
  updateUserRole,
  warnAccount,
  forceLogoutUser,
  listReports,
  handleReport,
  listEvents,
  toggleResolveEvent,
  resolveAllEvents,
  listAuditLogs,
} = wrapController(adminController);

const router = express.Router();
router.use(protect, requireAdmin);

router.get("/overview", getOverview);
router.get("/users", listUsers);
router.put("/users/:userId/suspend", suspendAccount);
router.put("/users/:userId/ban", banAccount);
router.put("/users/:userId/restore", restoreAccount);
router.put("/users/:userId/role", updateUserRole);
router.post("/users/:userId/warn", warnAccount);
router.post("/users/:userId/revoke-sessions", forceLogoutUser);

router.get("/reports", listReports);
router.put("/reports/:reportId", handleReport);

router.get("/events", listEvents);
router.put("/events/:eventId/resolve", toggleResolveEvent);
router.post("/events/resolve-all", resolveAllEvents);

router.get("/audit", listAuditLogs);

module.exports = router;
