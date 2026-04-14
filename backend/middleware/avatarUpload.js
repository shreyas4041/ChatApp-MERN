const multer = require("multer");
const path = require("path");
const fs = require("fs");

const avatarStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadPath = path.join(__dirname, "../uploads/avatars"); // Specific 'avatars' directory
    fs.mkdirSync(uploadPath, { recursive: true }); // Ensure directory exists
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    // Use user ID and timestamp for avatar filename uniqueness
    cb(
      null,
      `avatar-${req.user._id}-${Date.now()}${path.extname(file.originalname)}`
    );
  },
});

const avatarFileFilter = (req, file, cb) => {
  // Only allow image types for avatars
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(new Error("Only image files are allowed for avatars!"), false);
  }
};

const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 1024 * 1024 * 5 }, // Smaller limit for avatars (e.g., 5MB)
  fileFilter: avatarFileFilter,
});

module.exports = {
  avatarUpload: avatarUpload.single("avatar"), // For profile avatar (expects field name 'avatar')
};
