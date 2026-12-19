'use strict';
const { Server } = require('socket.io');
const { origins } = require('../config/cors');
const registry = require('../utils/socketRegistry');
const logger = require('../utils/logger');
const socketAuth = require('./socketAuth');
const chatSocket = require('./chatSocket');
const notificationSocket = require('./notificationSocket');
const presence = require('./presenceSocket');

function attach(httpServer) {
  const io = new Server(httpServer, {
    path: '/socket.io',
    cors: { origin: origins, credentials: true, methods: ['GET', 'POST'] },
    maxHttpBufferSize: 1e5, // 100 KB per event
  });
  registry.setIO(io);
  io.use(socketAuth);

  io.on('connection', async (socket) => {
    const { user } = socket;
    socket.join(`user:${user.id}`); // personal room: used for notifications, messages, receipts
    logger.debug('socket connected', { user: user.id, connections: (registry.presence.get(user.id) || new Set()).size + 1 });
    try {
      chatSocket(io, socket);
      notificationSocket(io, socket);
      await presence.onConnect(io, socket);
    } catch (err) {
      logger.error('socket setup failed', { message: err.message });
    }
    socket.on('error', (err) => logger.warn('socket error', { message: err.message }));
    socket.on('disconnect', () =>
      presence.onDisconnect(io, socket).catch((e) => logger.error('presence cleanup failed', { message: e.message }))
    );
  });
  return io;
}

module.exports = { attach };
