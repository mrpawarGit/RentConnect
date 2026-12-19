'use strict';
const Thread = require('../models/Thread');
const registry = require('../utils/socketRegistry');
const chat = require('../services/chatService');

/** Only people who share a thread learn about each other's presence. */
async function counterparts(user) {
  const threads = await Thread.find(user.role === 'tenant' ? { tenant: user.id } : { landlord: user.id })
    .select('tenant landlord')
    .lean();
  return [...new Set(threads.map((t) => String(chat.otherOf(t, user.id))))];
}

async function announce(user, online) {
  const evt = { userId: user.id, online, at: new Date().toISOString() };
  for (const id of await counterparts(user)) {
    registry.emitToUser(id, online ? 'user:online' : 'user:offline', evt);
    registry.emitToUser(id, 'presence:update', evt);
  }
}

module.exports = {
  onConnect: async (io, socket) => {
    const { user } = socket;
    const set = registry.presence.get(user.id) || new Set();
    const first = set.size === 0;
    set.add(socket.id);
    registry.presence.set(user.id, set);
    if (first) {
      await announce(user, true);
      await chat.markAllDeliveredFor(user.id);
    }
    socket.on('presence:query', async (_arg, ack) => {
      const ids = await counterparts(user);
      if (typeof ack === 'function') ack({ ok: true, presence: Object.fromEntries(ids.map((id) => [id, registry.isOnline(id)])) });
    });
  },
  onDisconnect: async (io, socket) => {
    const { user } = socket;
    const set = registry.presence.get(user.id);
    if (!set) return;
    set.delete(socket.id);
    if (set.size === 0) {
      registry.presence.delete(user.id); // only the LAST connection going away means offline
      await announce(user, false);
    }
  },
};
