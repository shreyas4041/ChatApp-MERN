const mongoose = require("mongoose");

const storySchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["text", "image", "video"],
      default: "text",
    },
    content: {
      type: String,
      trim: true,
      maxlength: 400,
      default: "",
    },
    mediaUrl: String,
    mimeType: String,
    bgColor: {
      type: String,
      maxlength: 40,
      default: "#4f46e5",
    },
    viewers: [
      {
        _id: false,
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        viewedAt: { type: Date, default: Date.now },
      },
    ],
    expiresAt: {
      type: Date,
      required: true,
      // No TTL index: the scheduler deletes expired stories and their files.
      index: true,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Story", storySchema);
