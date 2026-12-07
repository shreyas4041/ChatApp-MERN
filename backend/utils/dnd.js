const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  return h * 60 + m;
};

// True when `now` falls inside the user's do-not-disturb hours (their local time).
const isInDnd = (user, now = new Date()) => {
  const dnd = user?.privacy?.dnd;
  if (!dnd?.enabled) return false;
  const start = toMinutes(dnd.start);
  const end = toMinutes(dnd.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return false;

  const utc = now.getUTCHours() * 60 + now.getUTCMinutes();
  const local = (utc - (dnd.tzOffset || 0) + 1440) % 1440;
  // A window such as 22:00–07:00 wraps past midnight.
  return start < end ? local >= start && local < end : local >= start || local < end;
};

module.exports = { isInDnd };
