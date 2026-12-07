export const formatDuration = (seconds) => {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

// A leading =, +, - or @ would run as a formula in a spreadsheet.
const cell = (value) => {
  const text = String(value ?? "").replace(/^[=+\-@\t\r]/, "'$&");
  return `"${text.replace(/"/g, '""')}"`;
};

export const attendanceCsv = (people) =>
  [
    ["Username", "Name", "First joined", "Last left", "Minutes"],
    ...people.map((p) => [
      p.username,
      [p.firstName, p.lastName].filter(Boolean).join(" "),
      p.sessions[0]?.joinedAt || "",
      p.inMeeting ? "" : p.sessions[p.sessions.length - 1]?.leftAt || "",
      Math.round(p.totalSeconds / 60),
    ]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\n");
