const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { logSecurityEvent } = require("./securityLogger");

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
  ) {
    return "documents";
  }
  return "others";
};

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const baseUploadPath = path.join(__dirname, "../uploads");
    const subDirectory = getDestinationDirectory(file.mimetype);
    const finalUploadPath = path.join(baseUploadPath, subDirectory);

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
          finalUploadPath,
        );
      } catch (err) {
        console.error(`Error creating subdirectory '${subDirectory}':`, err);
        return cb(err);
      }
    }
    cb(null, finalUploadPath); // Save files to the dynamic subdirectory
  },
  filename: function (req, file, cb) {
    const originalExtension = path.extname(file.originalname);
    const sanitizedBaseName = path
      .basename(file.originalname, originalExtension)
      .replace(/[^a-zA-Z0-9-_]/g, "_")
      .slice(0, 60);

    cb(
      null,
      `${sanitizedBaseName || "upload"}-${Date.now()}-${Math.round(
        Math.random() * 1e9,
      )}${originalExtension.toLowerCase()}`,
    );
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "video/mp4",
    "video/webm",
    "video/mpeg",
    "video/quicktime",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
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
    logSecurityEvent("upload_rejected_type", {
      mimetype: file.mimetype,
      originalname: file.originalname,
    });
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
    if (err instanceof multer.MulterError) {
      const error = new Error("Invalid file upload request.");
      error.statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      error.publicMessage =
        err.code === "LIMIT_FILE_SIZE"
          ? "Uploaded file is too large."
          : "Invalid file upload request.";
      logSecurityEvent("upload_multer_error", { code: err.code }, req);
      return next(error);
    } else if (err) {
      const error = new Error("File upload failed.");
      error.statusCode = 400;
      error.publicMessage = "File upload failed.";
      logSecurityEvent("upload_failed", { error: err.message }, req);
      return next(error);
    }
    next();
  });
};
