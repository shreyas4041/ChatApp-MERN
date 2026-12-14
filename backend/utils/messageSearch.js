const { escapeRegex, isValidObjectId } = require("./validation");

const PAGE_SIZE = 40;

const TYPE_FILTERS = {
  image: { type: "image" },
  video: { type: "video" },
  audio: { type: "audio" },
  file: { type: "file" },
  link: { content: /https?:\/\//i },
};

const parseDate = (value) => {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Turns ?q=&sender=&type=&from=&to=&before= into a list of Mongo conditions.
// Returns null when there is nothing to search for. `before` is the "load more"
// cursor: the timestamp of the oldest result already shown.
const searchConditions = (query = {}) => {
  const conditions = [];
  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) {
    const pattern = new RegExp(escapeRegex(q.slice(0, 100)), "i");
    conditions.push({ $or: [{ content: pattern }, { fileName: pattern }, { "poll.question": pattern }] });
  }
  if (typeof query.type === "string" && Object.prototype.hasOwnProperty.call(TYPE_FILTERS, query.type)) {
    conditions.push(TYPE_FILTERS[query.type]);
  }
  if (typeof query.sender === "string" && isValidObjectId(query.sender)) {
    conditions.push({ sender: query.sender });
  }
  const from = parseDate(query.from);
  if (from) conditions.push({ timestamp: { $gte: from } });
  const to = parseDate(query.to);
  if (to) conditions.push({ timestamp: { $lte: to } });
  if (!conditions.length) return null;

  const before = parseDate(query.before);
  if (before) conditions.push({ timestamp: { $lt: before } });
  conditions.push({ $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] });
  return conditions;
};

module.exports = { PAGE_SIZE, searchConditions };
