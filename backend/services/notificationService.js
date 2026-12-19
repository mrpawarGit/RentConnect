'use strict';
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const { paginate } = require('../utils/pagination');
const registry = require('../utils/socketRegistry');
const logger = require('../utils/logger');

const toClient = (n) => (n && n.toObject ? n.toObject() : n);

/**
 * Persist first (so offline users still get it), then push in real time.
 * dedupeKey makes scheduled reminders idempotent. Never throws into business flows.
 */
async function create({ recipient, sender, type, title, message, relatedEntity, relatedEntityType, dedupeKey }) {
  try {
    if (!recipient) return null;
    let doc;
    try {
      doc = await Notification.create({ recipient, sender, type, title, message, relatedEntity, relatedEntityType, dedupeKey });
    } catch (err) {
      if (err.code === 11000 && dedupeKey) return null; // already sent
      throw err;
    }
    const payload = toClient(doc);
    registry.emitToUser(recipient, 'notification:new', payload);
    const unread = await Notification.countDocuments({ recipient, isRead: false });
    registry.emitToUser(recipient, 'notification:count', { unread });
    return payload;
  } catch (err) {
    logger.error('Failed to create notification', { type, message: err.message });
    return null;
  }
}

async function createMany(list) {
  return Promise.all(list.map(create));
}

async function list(userId, query) {
  const filter = { recipient: userId };
  if (query.unread === true || query.unread === 'true') filter.isRead = false;
  if (query.type) filter.type = query.type;
  return paginate(Notification, filter, query, { sortable: ['createdAt'], defaultSort: '-createdAt' });
}

const unreadCount = (userId) => Notification.countDocuments({ recipient: userId, isRead: false });

async function emitCount(userId) {
  registry.emitToUser(userId, 'notification:count', { unread: await unreadCount(userId) });
}

async function markRead(userId, id) {
  const n = await Notification.findOneAndUpdate(
    { _id: id, recipient: userId }, // ownership enforced in the query: no IDOR
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();
  if (!n) throw ApiError.notFound('Notification not found');
  registry.emitToUser(userId, 'notification:read', { id: String(id) });
  await emitCount(userId);
  return n;
}

async function markAllRead(userId) {
  const r = await Notification.updateMany({ recipient: userId, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
  registry.emitToUser(userId, 'notification:read', { all: true });
  await emitCount(userId);
  return { modified: r.modifiedCount };
}

async function remove(userId, id) {
  const r = await Notification.deleteOne({ _id: id, recipient: userId });
  if (!r.deletedCount) throw ApiError.notFound('Notification not found');
  await emitCount(userId);
}

module.exports = { create, createMany, list, unreadCount, markRead, markAllRead, remove };
