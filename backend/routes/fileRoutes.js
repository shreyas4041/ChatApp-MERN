const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { uploadFile } = require("../controllers/fileController");
const uploadMiddleware = require("../middleware/uploadMiddleware");
const { uploadLimiter } = require("../middleware/rateLimiters");

const router = express.Router();

router.post(
  "/upload",
  protect,
  uploadLimiter,
  uploadMiddleware("file"),
  uploadFile,
);

module.exports = router;
