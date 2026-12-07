// Live meeting rooms (process-local, like presence).
//   code -> Map(userId -> { socketId, user, media })
const rooms = new Map();
// Waiting room guests: code -> Map(userId -> { socketId, user, media })
const waitingRooms = new Map();
// Admitted guests (while waiting room is on): code -> Set(userId)
const admitted = new Map();
// In-meeting transient chat messages: code -> Array<{ id, user, text, timestamp }>
const chatLogs = new Map();
// Shared whiteboard strokes: code -> Array<stroke>
const whiteboards = new Map();

// Mesh WebRTC: every participant connects to every other one, so the cost
// grows quickly. 6 keeps CPU/bandwidth reasonable without a media server.
const MAX_PARTICIPANTS = 6;

const getRoom = (code) => rooms.get(code);
const roomSize = (code) => rooms.get(code)?.size || 0;
const roomName = (code) => `meeting:${code}`;

const addParticipant = (code, userId, entry) => {
  if (!rooms.has(code)) rooms.set(code, new Map());
  rooms.get(code).set(userId, entry);
};

const removeParticipant = (code, userId) => {
  const room = rooms.get(code);
  if (!room) return 0;
  room.delete(userId);
  if (room.size === 0) rooms.delete(code);
  return room.size;
};

const addWaiting = (code, userId, entry) => {
  if (!waitingRooms.has(code)) waitingRooms.set(code, new Map());
  waitingRooms.get(code).set(userId, entry);
};

const removeWaiting = (code, userId) => {
  const wr = waitingRooms.get(code);
  if (!wr) return;
  wr.delete(userId);
  if (wr.size === 0) waitingRooms.delete(code);
};

const getWaitingEntry = (code, userId) => waitingRooms.get(code)?.get(userId);

const listWaiting = (code) =>
  [...(waitingRooms.get(code) || [])].map(([userId, entry]) => ({
    userId,
    user: entry.user,
  }));

const markAdmitted = (code, userId) => {
  if (!admitted.has(code)) admitted.set(code, new Set());
  admitted.get(code).add(userId);
};

const isAdmitted = (code, userId) => Boolean(admitted.get(code)?.has(userId));

const appendChat = (code, msg) => {
  if (!chatLogs.has(code)) chatLogs.set(code, []);
  const list = chatLogs.get(code);
  list.push(msg);
  if (list.length > 100) list.shift();
};

const getChatLog = (code) => chatLogs.get(code) || [];

const appendStroke = (code, stroke) => {
  if (!whiteboards.has(code)) whiteboards.set(code, []);
  const list = whiteboards.get(code);
  list.push(stroke);
  if (list.length > 500) list.shift();
};

const getWhiteboard = (code) => whiteboards.get(code) || [];
const clearWhiteboard = (code) => whiteboards.set(code, []);

const closeRoom = (code) => {
  rooms.delete(code);
  waitingRooms.delete(code);
  admitted.delete(code);
  chatLogs.delete(code);
  whiteboards.delete(code);
};

const isUserInMeeting = (userId) => [...rooms.values()].some((room) => room.has(userId));

const listRooms = () => [...rooms].map(([code, room]) => ({ code, participants: room.size }));

const listParticipants = (code, exceptUserId) =>
  [...(rooms.get(code) || [])]
    .filter(([userId]) => userId !== exceptUserId)
    .map(([userId, entry]) => ({ userId, user: entry.user, media: entry.media }));

module.exports = {
  MAX_PARTICIPANTS,
  getRoom,
  roomSize,
  roomName,
  addParticipant,
  removeParticipant,
  addWaiting,
  removeWaiting,
  getWaitingEntry,
  listWaiting,
  markAdmitted,
  isAdmitted,
  appendChat,
  getChatLog,
  appendStroke,
  getWhiteboard,
  clearWhiteboard,
  closeRoom,
  listRooms,
  isUserInMeeting,
  listParticipants,
};
