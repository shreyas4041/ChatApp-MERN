export const SLASH_COMMANDS = [
  { name: "remind", usage: "/remind in 10m stand up", help: "Remind yourself later" },
  { name: "poll", usage: "/poll Lunch? | Pizza | Salad", help: "Start a poll" },
  { name: "invite", usage: "/invite @username", help: "Add someone to this chat" },
  { name: "shrug", usage: "/shrug text", help: "Adds ¯\\_(ツ)_/¯" },
];

// Anything else starting with "/" (a file path, say) is sent as normal text.
export const parseSlashCommand = (text) => {
  const match = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!match) return null;
  const name = match[1].toLowerCase();
  if (!SLASH_COMMANDS.some((c) => c.name === name)) return null;
  return { name, args: (match[2] || "").trim() };
};

const UNIT_MS = { m: 60 * 1000, h: 3600 * 1000, d: 24 * 3600 * 1000 };
const UNIT = "(?:days?|d|hours?|hrs?|h|minutes?|mins?|m)";
const DURATION = `(?:\\d+\\s*${UNIT}\\s*)+`;

const durationMs = (value) =>
  [...value.matchAll(new RegExp(`(\\d+)\\s*(${UNIT})`, "gi"))].reduce(
    (sum, [, amount, unit]) => sum + Number(amount) * UNIT_MS[unit[0].toLowerCase()],
    0,
  );

const atTime = (now, hours, minutes, dayOffset) => {
  const when = new Date(now);
  when.setHours(hours, minutes, 0, 0);
  if (dayOffset) when.setDate(when.getDate() + dayOffset);
  else if (when <= now) when.setDate(when.getDate() + 1);
  return when;
};

// Understands "in 10m x", "2h x", "x in 1h30m", "at 15:30 x", "tomorrow 9:00 x".
export const parseReminder = (args, now = new Date()) => {
  const text = args.replace(/^me\s+/i, "").trim();
  const done = (when, note) => {
    const clean = note.replace(/^(to|that|about)\s+/i, "").trim();
    return when && clean ? { when, note: clean } : null;
  };
  const after = (ms, note) => done(ms > 0 ? new Date(now.getTime() + ms) : null, note);

  let m = new RegExp(`^(?:in\\s+)?(${DURATION})(?=\\s|$)([\\s\\S]*)$`, "i").exec(text);
  if (m) return after(durationMs(m[1]), m[2]);

  m = /^tomorrow(?:\s+(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d))?\s+([\s\S]+)$/i.exec(text);
  if (m) return done(atTime(now, m[1] ? Number(m[1]) : 9, m[2] ? Number(m[2]) : 0, 1), m[3]);

  m = /^(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\s+([\s\S]+)$/i.exec(text);
  if (m) return done(atTime(now, Number(m[1]), Number(m[2])), m[3]);

  m = new RegExp(`^([\\s\\S]+?)\\s+in\\s+(${DURATION})$`, "i").exec(text);
  if (m) return after(durationMs(m[2]), m[1]);
  return null;
};

// "Question | A | B", or "Question" "A" "B".
export const parsePoll = (args) => {
  const quoted = [...args.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1].trim());
  const parts = (quoted.length >= 3 ? quoted : args.split("|")).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3 || parts.length > 11) return null;
  const [question, ...options] = parts;
  return { question, options };
};
