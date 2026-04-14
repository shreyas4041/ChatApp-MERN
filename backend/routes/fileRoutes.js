const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware"); // Your multer config
const { uploadFile } = require("../controllers/fileController");
const uploadMiddleware = require("../middleware/uploadMiddleware");

const router = express.Router();

// router.post("/upload", protect, upload.single("file"), uploadFile); // 'file' is the field name in FormData
router.post('/upload', protect, uploadMiddleware('file'), uploadFile);

module.exports = router;
