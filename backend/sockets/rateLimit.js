'use strict';
/** Sliding-window limiter per socket. limit(socket, key, max, windowMs) -> true if allowed. */
module.exports = function limit(socket, key, max, windowMs) {
  socket.data.hits = socket.data.hits || {};
  const now = Date.now();
  const arr = (socket.data.hits[key] || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    socket.data.hits[key] = arr;
    return false;
  }
  arr.push(now);
  socket.data.hits[key] = arr;
  return true;
};
