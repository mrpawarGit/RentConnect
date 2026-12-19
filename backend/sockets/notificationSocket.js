'use strict';
const notifications = require('../services/notificationService');
const { isValidId } = require('../utils/objectId');

module.exports = (io, socket) => {
  const { user } = socket;
  socket.on('notification:read', async (arg, ack) => {
    try {
      if (!isValidId(arg && arg.id)) return ack && ack({ ok: false, error: 'Invalid id' });
      await notifications.markRead(user.id, arg.id); // scoped to recipient in the query
      return ack && ack({ ok: true });
    } catch (e) {
      return ack && ack({ ok: false, error: e.statusCode ? e.message : 'Something went wrong' });
    }
  });
  socket.on('notification:count', async (_arg, ack) => {
    const unread = await notifications.unreadCount(user.id);
    if (typeof ack === 'function') ack({ ok: true, unread });
    else socket.emit('notification:count', { unread });
  });
};
