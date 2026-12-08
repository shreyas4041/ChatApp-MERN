const pad = (n) => String(n).padStart(2, "0");

const formatUtcIcs = (date) => {
  const d = new Date(date);
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
};

const escapeIcs = (text = "") =>
  String(text)
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

/**
 * Generates an RFC 5545 .ics calendar invite for a Vynora meeting.
 */
const buildMeetingIcs = (meeting, joinUrl) => {
  const start = meeting.scheduledFor ? new Date(meeting.scheduledFor) : new Date();
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Vynora//Meetings//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${meeting._id}@vynora.app`,
    `DTSTAMP:${formatUtcIcs(new Date())}`,
    `DTSTART:${formatUtcIcs(start)}`,
    `DTEND:${formatUtcIcs(end)}`,
    `SUMMARY:${escapeIcs(meeting.title || "Vynora Meeting")}`,
    `DESCRIPTION:${escapeIcs(`Join Vynora meeting: ${joinUrl}`)}`,
    `URL:${escapeIcs(joinUrl)}`,
  ];

  if (meeting.recurrence === "daily") lines.push("RRULE:FREQ=DAILY");
  else if (meeting.recurrence === "weekly") lines.push("RRULE:FREQ=WEEKLY");

  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
};

module.exports = { buildMeetingIcs };
