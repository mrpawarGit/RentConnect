'use strict';
/** Lets services emit real-time events without importing the socket server (avoids circular deps). */
let io = null;
const presence = new Map(); // userId -> Set(socketId)

module.exports = {
  setIO(instance) {
    io = instance;
  },
  getIO() {
    return io;
  },
  emitToUser(userId, event, payload) {
    if (io) io.to(`user:${String(userId)}`).emit(event, payload);
  },
  disconnectUser(userId) {
    if (io) io.in(`user:${String(userId)}`).disconnectSockets(true);
  },
  presence,
  isOnline: (userId) => (presence.get(String(userId)) || new Set()).size > 0,
};
