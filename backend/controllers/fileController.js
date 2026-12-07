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
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded." });
  }

  const subDirectory = getSubdirectoryForMimetype(req.file.mimetype);
  const fileUrl = `/uploads/${subDirectory}/${req.file.filename}`;

  res.status(201).json({
    message: "File uploaded successfully",
    fileUrl,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
    fileSize: req.file.size,
  });
};
