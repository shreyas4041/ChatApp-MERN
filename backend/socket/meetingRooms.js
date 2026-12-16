// Live meeting rooms (process-local, like presence).
//   code -> Map(userId -> { socketId, user, media })
const rooms = new Map();
// Waiting room guests: code -> Map(userId -> { socketId, user, media })
const waitingRooms = new Map();
// Admitted guests (while waiting room is on): code -> Set(userId)
const admitted = new Map();
// Shared whiteboard strokes: code -> Array<stroke>
const whiteboards = new Map();
// Live in-meeting polls: code -> Array<{ id, question, options: [{ text, votes: string[] }], createdBy }>
const polls = new Map();
// Breakout rooms: code -> Array<{ id, name, members: string[] }>
const breakouts = new Map();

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

const appendStroke = (code, stroke) => {
  if (!whiteboards.has(code)) whiteboards.set(code, []);
  const list = whiteboards.get(code);
  list.push(stroke);
  if (list.length > 500) list.shift();
};

const getWhiteboard = (code) => whiteboards.get(code) || [];
const clearWhiteboard = (code) => whiteboards.set(code, []);

const getPolls = (code) => polls.get(code) || [];
const addPoll = (code, poll) => {
  if (!polls.has(code)) polls.set(code, []);
  const list = polls.get(code);
  list.push(poll);
  if (list.length > 50) list.shift();
  return list;
};
const votePoll = (code, pollId, optionIndex, userId) => {
  const list = polls.get(code);
  if (!list) return null;
  const poll = list.find((p) => p.id === pollId);
  if (!poll || optionIndex < 0 || optionIndex >= poll.options.length) return null;
  poll.options.forEach((opt, idx) => {
    const has = opt.votes.includes(userId);
    if (idx === optionIndex && !has) opt.votes.push(userId);
    else if (idx !== optionIndex && has) opt.votes = opt.votes.filter((id) => id !== userId);
  });
  return list;
};

const getBreakouts = (code) => breakouts.get(code) || [];
const createBreakouts = (code, names) => {
  const list = names.map((name, idx) => ({ id: `room-${idx + 1}`, name, members: [] }));
  breakouts.set(code, list);
  return list;
};
const joinBreakout = (code, roomId, userId) => {
  const list = breakouts.get(code);
  if (!list) return [];
  list.forEach((r) => {
    r.members = r.members.filter((id) => id !== userId);
    if (roomId && r.id === roomId) r.members.push(userId);
  });
  return list;
};
const closeBreakouts = (code) => {
  breakouts.set(code, []);
  return [];
};

const closeRoom = (code) => {
  rooms.delete(code);
  waitingRooms.delete(code);
  admitted.delete(code);
  whiteboards.delete(code);
  polls.delete(code);
  breakouts.delete(code);
};

const isUserInMeeting = (userId) => [...rooms.values()].some((room) => room.has(userId));

const listRooms = () => [...rooms].map(([code, room]) => ({ code, participants: room.size }));

const listParticipants = (code, exceptUserId) =>
  [...(rooms.get(code) || [])]
    .filter(([userId]) => userId !== exceptUserId)
    .map(([userId, entry]) => ({ userId, user: entry.user, media: entry.media }));

module.exports = {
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
  appendStroke,
  getWhiteboard,
  clearWhiteboard,
  getPolls,
  addPoll,
  votePoll,
  getBreakouts,
  createBreakouts,
  joinBreakout,
  closeBreakouts,
  closeRoom,
  listRooms,
  isUserInMeeting,
  listParticipants,
};
