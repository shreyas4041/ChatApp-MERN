// Only the newest part of a long chat is put on screen, so the page stays fast.
// Scrolling up reveals more, and returning to the bottom trims it again.
export const WINDOW_SIZE = 60;
export const WINDOW_STEP = 40;
export const SHOW_ALL = "all";

// Index of the first message to render. `anchorId` holds the top still while
// the reader is scrolled up, so new messages do not shift what they are reading.
export const windowStart = (messages, anchorId, size = WINDOW_SIZE) => {
  if (anchorId === SHOW_ALL) return 0;
  if (anchorId) {
    const index = messages.findIndex((m) => m._id === anchorId);
    if (index >= 0) return index;
  }
  return Math.max(0, messages.length - size);
};

// Consecutive messages from one sender within five minutes share an avatar.
export const startsNewGroup = (message, previous) => {
  if (!previous) return true;
  const at = new Date(message.timestamp);
  const before = new Date(previous.timestamp);
  return (
    previous.sender?._id !== message.sender?._id ||
    previous.botName !== message.botName ||
    at - before > 5 * 60 * 1000 ||
    at.toDateString() !== before.toDateString()
  );
};
