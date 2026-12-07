const Story = require("../models/Story");
const User = require("../models/User");
const { scheduleFileCleanup } = require("../services/fileCleanupService");
const { emitToUsers } = require("../socketSetup");
const { SENDER_FIELDS, idOf } = require("../utils/conversationService");
const { isValidObjectId, HttpError } = require("../utils/validation");

const LIFETIME_MS = 24 * 3600 * 1000;
const MAX_ACTIVE = 20;

// Stories are shared with friends only (and never across a block).
const audienceOf = async (userId) => {
  const me = await User.findById(userId).select("friends blockedUsers");
  const friends = await User.find({
    _id: { $in: me.friends, $nin: me.blockedUsers },
    blockedUsers: { $ne: userId },
  }).select("_id");
  return friends.map((f) => idOf(f));
};

// GET /api/stories — grouped by author: mine first, then unseen ones.
exports.listStories = async (req, res) => {
  const me = idOf(req.user._id);
  const authors = [me, ...(await audienceOf(me))];
  const stories = await Story.find({ author: { $in: authors }, expiresAt: { $gt: new Date() } })
    .populate("author", SENDER_FIELDS)
    .populate("viewers.user", SENDER_FIELDS)
    .sort({ createdAt: 1 })
    .lean();

  const groups = new Map();
  for (const { viewers = [], author, ...story } of stories) {
    if (!author) continue;
    const key = idOf(author);
    if (!groups.has(key)) groups.set(key, { author, isMine: key === me, hasUnseen: false, stories: [] });
    const group = groups.get(key);
    const viewed = viewers.some((v) => idOf(v.user) === me);
    if (!group.isMine && !viewed) group.hasUnseen = true;
    // Only the author learns who has looked.
    group.stories.push({ ...story, viewed, ...(group.isMine && { viewers }) });
  }

  res.json(
    [...groups.values()].sort((a, b) => b.isMine - a.isMine || b.hasUnseen - a.hasUnseen),
  );
};

// POST /api/stories { type, content?, mediaUrl?, mimeType?, bgColor? }
exports.createStory = async (req, res) => {
  const { type = "text", content = "", mediaUrl, mimeType, bgColor } = req.body || {};
  if (!["text", "image", "video"].includes(type)) throw new HttpError(400, "Invalid story type");
  if (typeof content !== "string" || content.length > 400) {
    throw new HttpError(400, "Story text must be 400 characters or fewer.");
  }
  if (type === "text" && !content.trim()) throw new HttpError(400, "Write something for your story.");
  if (
    type !== "text" &&
    (typeof mediaUrl !== "string" || !mediaUrl.startsWith("/uploads/") || mediaUrl.includes(".."))
  ) {
    throw new HttpError(400, "Upload a photo or video first.");
  }
  if ((await Story.countDocuments({ author: req.user._id, expiresAt: { $gt: new Date() } })) >= MAX_ACTIVE) {
    throw new HttpError(400, `You can have ${MAX_ACTIVE} stories at a time.`);
  }

  const story = await Story.create({
    author: req.user._id,
    type,
    content: content.trim(),
    mediaUrl: type === "text" ? undefined : mediaUrl,
    mimeType: typeof mimeType === "string" ? mimeType.slice(0, 100) : undefined,
    bgColor: /^#[0-9a-fA-F]{6}$/.test(bgColor) ? bgColor : undefined,
    expiresAt: new Date(Date.now() + LIFETIME_MS),
  });
  emitToUsers([req.user._id, ...(await audienceOf(req.user._id))], "storiesUpdated", {});
  res.status(201).json(story);
};

// POST /api/stories/:storyId/view
exports.viewStory = async (req, res) => {
  if (!isValidObjectId(req.params.storyId)) throw new HttpError(400, "Invalid story ID");
  const story = await Story.findOne({ _id: req.params.storyId, expiresAt: { $gt: new Date() } });
  const me = idOf(req.user._id);
  if (!story || (idOf(story.author) !== me && !(await audienceOf(me)).includes(idOf(story.author)))) {
    throw new HttpError(404, "Story not found");
  }
  if (idOf(story.author) !== me) {
    const { modifiedCount } = await Story.updateOne(
      { _id: story._id, "viewers.user": { $ne: req.user._id } },
      { $push: { viewers: { user: req.user._id, viewedAt: new Date() } } },
    );
    // The author's view count updates while they are looking.
    if (modifiedCount) emitToUsers([story.author], "storiesUpdated", {});
  }
  res.json({ _id: story._id });
};

exports.deleteStory = async (req, res) => {
  if (!isValidObjectId(req.params.storyId)) throw new HttpError(400, "Invalid story ID");
  const story = await Story.findOneAndDelete({ _id: req.params.storyId, author: req.user._id });
  if (!story) throw new HttpError(404, "Story not found");
  if (story.mediaUrl) scheduleFileCleanup(story.mediaUrl);
  emitToUsers([req.user._id, ...(await audienceOf(req.user._id))], "storiesUpdated", {});
  res.json({ _id: story._id });
};
