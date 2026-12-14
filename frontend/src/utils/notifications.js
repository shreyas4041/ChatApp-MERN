// Helpers for the Alerts panel.

const SERVER_TIME = / on ([A-Z][a-z]{2}, \d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2}) UTC/;

// Meeting invites arrive with a UTC time; show it in the reader's own time.
export const readableContent = (content) =>
  String(content || "").replace(SERVER_TIME, (match, stamp) => {
    const date = new Date(`${stamp} GMT`);
    if (Number.isNaN(date.getTime())) return match;
    return ` on ${date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
  });

const KINDS = {
  friendRequest: "friend",
  friendRequestAccepted: "friend",
  friendRequestDeclined: "friend",
  newMessage: "message",
  messageReceived: "message",
  mention: "mention",
  threadReply: "reply",
  reminder: "reminder",
  taskAssigned: "task",
  taskDue: "task",
  callMissed: "missedCall",
  groupCallStarted: "call",
  meetingInvite: "meeting",
  meetingReminder: "meeting",
  meetingCancelled: "meeting",
  channelInvite: "channel",
  workspaceInvite: "workspace",
  newDeviceLogin: "security",
  accountWarning: "security",
};

// Anything not listed above is about a group.
export const kindOf = (type) => KINDS[type] || "group";

export const isToday = (date) => new Date(date).toDateString() === new Date().toDateString();
