'use strict';
const chat = require('../services/chatService');
const limit = require('./rateLimit');
const logger = require('../utils/logger');
const { isValidId } = require('../utils/objectId');

const reply = (ack, payload) => typeof ack === 'function' && ack(payload);
const fail = (ack, err) => reply(ack, { ok: false, error: err.statusCode && err.statusCode < 500 ? err.message : 'Something went wrong' });

module.exports = (io, socket) => {
  const { user } = socket;
  socket.data.threads = new Set(); // rooms this socket was VERIFIED to belong to

  async function join(threadId) {
    if (!isValidId(threadId)) throw Object.assign(new Error('Invalid thread id'), { statusCode: 400 });
    await chat.requireThread(user.id, threadId); // throws 404 for non-members: no room is ever joined first
    socket.join(`thread:${threadId}`);
    socket.data.threads.add(String(threadId));
  }

  socket.on('thread:join', async (arg, ack) => {
    try {
      await join(typeof arg === 'object' && arg ? arg.threadId : arg);
      reply(ack, { ok: true });
    } catch (e) {
      fail(ack, e);
    }
  });

  socket.on('thread:leave', (arg, ack) => {
    const id = String(typeof arg === 'object' && arg ? arg.threadId : arg);
    socket.leave(`thread:${id}`);
    socket.data.threads.delete(id);
    reply(ack, { ok: true });
  });

  socket.on('thread:opened', async (arg, ack) => {
    try {
      const threadId = arg && arg.threadId;
      await join(threadId); // membership verified BEFORE the room is joined
      const evt = await chat.markThreadRead(user, threadId);
      reply(ack, { ok: true, ...evt });
    } catch (e) {
      fail(ack, e);
    }
  });

  socket.on('message:send', async (payload, ack) => {
    try {
      if (!limit(socket, 'send', 20, 10000)) return reply(ack, { ok: false, error: 'You are sending messages too quickly' });
      const { threadId, body, attachments, clientMessageId } = payload || {};
      if (!isValidId(threadId)) throw Object.assign(new Error('threadId required'), { statusCode: 400 });
      // `from` / `to` in the payload are ignored: sender = authenticated socket, recipient = thread relation
      const { message, duplicate } = await chat.sendMessage(user, threadId, {
        body: typeof body === 'string' ? body : '',
        attachments: Array.isArray(attachments) ? attachments : [],
        clientMessageId: typeof clientMessageId === 'string' ? clientMessageId.slice(0, 64) : undefined,
      });
      return reply(ack, { ok: true, message, duplicate });
    } catch (e) {
      if (!e.statusCode) logger.error('socket message:send failed', { message: e.message });
      return fail(ack, e);
    }
  });

  socket.on('message:delivered', async (arg, ack) => {
    try {
      if (isValidId(arg && arg.messageId)) await chat.markDelivered(user, arg.messageId);
      reply(ack, { ok: true });
    } catch (e) {
      fail(ack, e);
    }
  });

  socket.on('message:read', async (arg, ack) => {
    try {
      if (!isValidId(arg && arg.messageId)) throw Object.assign(new Error('Invalid message id'), { statusCode: 400 });
      await chat.markMessageRead(user, arg.messageId);
      reply(ack, { ok: true });
    } catch (e) {
      fail(ack, e);
    }
  });

  socket.on('message:read:bulk', async (arg, ack) => {
    try {
      if (!isValidId(arg && arg.threadId)) throw Object.assign(new Error('Invalid thread id'), { statusCode: 400 });
      reply(ack, { ok: true, ...(await chat.markThreadRead(user, arg.threadId)) });
    } catch (e) {
      fail(ack, e);
    }
  });

  socket.on('typing', (arg) => {
    const threadId = arg && String(arg.threadId);
    // only for rooms this socket has been verified to belong to; throttled
    if (!threadId || !socket.data.threads.has(threadId)) return;
    if (!limit(socket, 'typing', 10, 5000)) return;
    socket.to(`thread:${threadId}`).emit('typing', { threadId, userId: user.id, isTyping: Boolean(arg.isTyping) });
  });
};
