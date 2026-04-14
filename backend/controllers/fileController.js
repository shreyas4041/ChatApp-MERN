const getSubdirectoryForMimetype = (mimetype) => {
  if (mimetype.startsWith("image/")) return "photos";
  if (mimetype.startsWith("video/")) return "videos";
  if (mimetype.startsWith("audio/")) return "audios";
  if (
    mimetype === "application/pdf" ||
    mimetype === "application/msword" ||
    mimetype ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mimetype === "text/plain"
  )
    return "documents";
  return "others";
};

exports.uploadFile = (req, res) => {
  console.log("fileController req.file:====>>>", req.file); // Keep this log
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded." });
  }

  const subDirectory = getSubdirectoryForMimetype(req.file.mimetype);
  // Construct the URL to include the subdirectory
  const fileUrl = `/uploads/${subDirectory}/${req.file.filename}`;

  console.log("Generated fileUrl:", fileUrl); // Add this log

  res.status(201).json({
    message: "File uploaded successfully",
    fileUrl: fileUrl,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    fileSize: req.file.size,
  });
};
