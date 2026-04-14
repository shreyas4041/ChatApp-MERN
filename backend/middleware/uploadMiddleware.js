// backend/middleware/uploadMiddleware.js
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Function to determine the subdirectory based on mimetype
const getDestinationDirectory = (mimetype) => {
  if (mimetype.startsWith("image/")) {
    return "photos";
  } else if (mimetype.startsWith("video/")) {
    return "videos";
  } else if (mimetype.startsWith("audio/")) {
    return "audios";
  } else if (
    mimetype === "application/pdf" ||
    mimetype === "application/msword" ||
    mimetype ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mimetype === "text/plain"
    // Add other document types here that should go into 'files'
  ) {
    return "documents"; // Changed from 'files' to 'documents' for clarity, you can keep 'files'
  }
  return "others"; // A fallback directory for anything else
};

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const baseUploadPath = path.join(__dirname, "../uploads"); // Base 'uploads' directory
    const subDirectory = getDestinationDirectory(file.mimetype);
    const finalUploadPath = path.join(baseUploadPath, subDirectory);

    // Ensure the base uploads directory exists
    if (!fs.existsSync(baseUploadPath)) {
      try {
        fs.mkdirSync(baseUploadPath, { recursive: true });
        console.log("Base uploads directory created:", baseUploadPath);
      } catch (err) {
        console.error("Error creating base uploads directory:", err);
        return cb(err);
      }
    }

    // Ensure the specific subdirectory exists
    if (!fs.existsSync(finalUploadPath)) {
      try {
        fs.mkdirSync(finalUploadPath, { recursive: true });
        console.log(
          `Subdirectory '${subDirectory}' created in uploads:`,
          finalUploadPath
        );
      } catch (err) {
        console.error(`Error creating subdirectory '${subDirectory}':`, err);
        return cb(err);
      }
    }
    cb(null, finalUploadPath); // Save files to the dynamic subdirectory
  },
  filename: function (req, file, cb) {
    // Using a more unique filename to avoid potential collisions
    // cb(
    //   null,
    //   Date.now() +
    //     "-" +
    //     Math.round(Math.random() * 1e9) +
    //     path.extname(file.originalname)
    // );
    // Or keep your original:
    cb(
      null,
      file.originalname + "-" + Date.now() + path.extname(file.originalname)
    );
  },
});

const fileFilter = (req, file, cb) => {
  console.log("[FileFilter] ENTERED. File details:", {
    originalname: file.originalname,
    mimetype: file.mimetype,
    fieldname: file.fieldname,
    size: file.size,
  });

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "video/mp4",
    "video/mpeg",
    "video/quicktime",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/vnd.trolltech.linguist",
    "application/zip",
    "application/x-zip-compressed",
    "application/x-zip",
    "application/x-rar-compressed",
    "application/x-rar",
    "application/x-7z-compressed",
    "application/x-7z",
    "application/x-tar",
    "application/x-tar.gz",
    "application/x-tar.bz2",
    "application/x-tar.xz",
    "application/x-tar.lz",
    "application/x-tar.lzma",
    "application/x-tar.z",
    "application/x-tar.Z",
    "application/x-tar.tgz",
    "application/x-tar.tbz",
    "application/x-tar.tbz2",
    "application/x-tar.txz",
    "application/x-tar.txz2",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true); // Accept the file
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}`), false);
  }
};

const upload = multer({
  storage: storage,
  limits: { fileSize: 1024 * 1024 * 25 }, // 25MB
  fileFilter: fileFilter,
});

module.exports = (fieldName) => (req, res, next) => {
  const uploader = upload.single(fieldName);

  uploader(req, res, function (err) {
    if (err) {
      console.error(
        "[UploadMiddleware] Error received by uploader callback:",
        err
      );
    } else {
      console.log("[UploadMiddleware] Uploader callback received NO error.");
    }

    // Your existing error handling
    if (err instanceof multer.MulterError) {
      return res
        .status(400)
        .json({ message: `File Upload Error (Multer): ${err.message}` });
    } else if (err) {
      return res
        .status(400)
        .json({ message: err.message || "File upload failed." });
    }
    next();
  });
};
