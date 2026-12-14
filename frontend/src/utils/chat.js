import { API_URL } from "../api";

export const fileUrlOf = (path) => {
  if (!path) return null;
  if (/^(https?:|blob:|data:)/i.test(path)) return path;
  return `${API_URL.replace(/\/api\/?$/, "")}${path}`;
};

export const otherMemberOf = (conversation, myId) =>
  conversation?.members?.find((m) => m._id !== myId) || null;

// "#general", the group's name, or the other person.
export const titleOf = (conversation, myId) => {
  if (!conversation) return "";
  if (conversation.isSaved) return "Saved Messages";
  if (conversation.isChannel) return `#${conversation.name}`;
  if (conversation.isGroupChat) return conversation.name || "Group";
  return otherMemberOf(conversation, myId)?.username || "Unknown user";
};

export const isAdminOf = (conversation, myId) => {
  if (!conversation?.isGroupChat) return false;
  const primary = conversation.admin?._id || conversation.admin;
  return primary === myId || (conversation.adminIds || []).includes(myId);
};

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  return h * 60 + m;
};

// Same rule as the server, using this device's own clock.
export const isInDnd = (user, now = new Date()) => {
  const dnd = user?.privacy?.dnd;
  if (!dnd?.enabled) return false;
  const start = toMinutes(dnd.start);
  const end = toMinutes(dnd.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return false;
  const minute = now.getHours() * 60 + now.getMinutes();
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
};

export const snippetOf = (message) =>
  message?.content && message.type !== "sticker"
    ? message.content
    : message?.fileName || (message?.type ? `[${message.type}]` : "");

// Saves a server response (blob) as a file.
export const saveBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

// Time of day for today, otherwise the date (chat list rows).
export const formatListTime = (timestamp) => {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

// Fired when something wants the open chat to show its messages, not another tab.
export const SHOW_CHAT_EVENT = "vynora:show-chat";
