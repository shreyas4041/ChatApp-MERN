// In-memory presence registry (one entry per connected socket).
// NOTE: this is process-local. To scale beyond a single instance, back it
// with Redis and add the @socket.io/redis-adapter.
const userSockets = new Map(); // userId -> Set<socketId>

const addSocket = (userId, socketId) => {
  if (!userSockets.has(userId)) userSockets.set(userId, new Set());
  const sockets = userSockets.get(userId);
  sockets.add(socketId);
  return sockets.size; // 1 => first connection of this user
};

const removeSocket = (userId, socketId) => {
  const sockets = userSockets.get(userId);
  if (!sockets) return 0;
  sockets.delete(socketId);
  if (sockets.size === 0) userSockets.delete(userId);
  return sockets.size; // 0 => last connection closed
};

const isOnline = (userId) => (userSockets.get(userId)?.size || 0) > 0;
const onlineUserIds = () => [...userSockets.keys()];

module.exports = { addSocket, removeSocket, isOnline, onlineUserIds };
