let io;

const setIo = (socketIoInstance) => {
  io = socketIoInstance;
};

const getIo = () => {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
};

const toRoomIds = (ids) => [...new Set((ids || []).map((id) => String(id?._id || id)))];

// Emit to every socket of the given users (each user has a room named by id).
// Delivery never depends on which conversation rooms a client has joined.
const emitToUsers = (userIds, event, payload) => {
  if (!io) return;
  const rooms = toRoomIds(userIds);
  if (rooms.length === 0) return;
  getIo().to(rooms).emit(event, payload);
};

// Keep per-conversation rooms (used for typing indicators) in sync.
const joinUsersToConversationRoom = (userIds, conversationId) => {
  if (!io) return;
  toRoomIds(userIds).forEach((userId) =>
    getIo().in(userId).socketsJoin(String(conversationId)),
  );
};

const removeUsersFromConversationRoom = (userIds, conversationId) => {
  if (!io) return;
  toRoomIds(userIds).forEach((userId) =>
    getIo().in(userId).socketsLeave(String(conversationId)),
  );
};

module.exports = {
  setIo,
  getIo,
  emitToUsers,
  joinUsersToConversationRoom,
  removeUsersFromConversationRoom,
};
