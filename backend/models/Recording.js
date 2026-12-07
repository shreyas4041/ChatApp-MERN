const mongoose = require("mongoose");

const recordingSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    sourceType: {
      type: String,
      enum: ["call", "meeting"],
      default: "call",
    },
    duration: {
      type: Number,
      default: 0,
    },
    fileUrl: {
      type: String,
      required: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    mimeType: {
      type: String,
      default: "video/webm",
    },
    participants: [
      {
        type: String,
        maxlength: 80,
      },
    ],
    driveFileId: String,
    driveWebViewLink: String,
    syncedToDriveAt: Date,
  },
  { timestamps: true },
);

recordingSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model("Recording", recordingSchema);
