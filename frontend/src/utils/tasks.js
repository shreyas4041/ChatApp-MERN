// Value for <input type="datetime-local">, in the reader's own time zone.
export const toLocalInput = (date) => {
  if (!date) return "";
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);

export const isOverdue = (task, now = Date.now()) =>
  Boolean(!task.done && task.dueAt && new Date(task.dueAt).getTime() < now);

export const formatDue = (date) =>
  new Date(date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
