'use strict';
const ApiError = require('../utils/ApiError');
const Thread = require('../models/Thread');
const Message = require('../models/Message');
const Tenancy = require('../models/Tenancy');
const User = require('../models/User');
const Notification = require('../models/Notification');
const notifications = require('./notificationService');
const registry = require('../utils/socketRegistry');

const ATT_RE = /^\/api\/v1\/files\/chat\/[A-Za-z0-9._-]+$/;
const isMember = (thread, userId) => [String(thread.tenant), String(thread.landlord)].includes(String(userId));
const roleIn = (thread, userId) => (String(thread.tenant) === String(userId) ? 'tenant' : 'landlord');
const otherOf = (thread, userId) => (String(thread.tenant) === String(userId) ? thread.landlord : thread.tenant);
const POP = [
  { path: 'tenant', select: 'name email' },
  { path: 'landlord', select: 'name email' },
  { path: 'property', select: 'title address' },
];

/** Loads a thread and proves the caller belongs to it. Never reveals whether other threads exist. */
async function requireThread(userId, threadId) {
  const thread = await Thread.findById(threadId);
  if (!thread || !isMember(thread, userId)) throw ApiError.notFound('Thread not found');
  return thread;
}

async function assertCanTalk(thread) {
  // messaging requires an ACTIVE tenancy between the two people (history stays readable)
  const ok = await Tenancy.exists({ tenant: thread.tenant, landlord: thread.landlord, status: 'active' });
  if (!ok) throw ApiError.forbidden('You can only message someone you currently have an active tenancy with');
}

async function ensureThread(user, { tenantId, landlordId, otherUserId, propertyId }) {
  if (!['tenant', 'landlord'].includes(user.role)) throw ApiError.forbidden('Only tenants and landlords can chat');
  // The caller's identity comes from the token; a client-supplied id can only name the OTHER party.
  const t = user.role === 'tenant' ? user.id : tenantId || otherUserId;
  const l = user.role === 'landlord' ? user.id : landlordId || otherUserId;
  if (!t || !l) throw ApiError.badRequest('The other participant is required');
  if (user.role === 'tenant' && tenantId && String(tenantId) !== user.id)
    throw ApiError.forbidden("You can only create threads you're part of");
  if (user.role === 'landlord' && landlordId && String(landlordId) !== user.id)
    throw ApiError.forbidden("You can only create threads you're part of");

  const [tenant, landlord] = await Promise.all([User.findById(t).select('role status'), User.findById(l).select('role status')]);
  if (!tenant || tenant.role !== 'tenant') throw ApiError.badRequest('Invalid tenant');
  if (!landlord || landlord.role !== 'landlord') throw ApiError.badRequest('Invalid landlord');
  const tenancy = await Tenancy.findOne({ tenant: t, landlord: l, status: 'active', ...(propertyId ? { property: propertyId } : {}) });
  const existing = await Thread.findOne({ tenant: t, landlord: l });
  if (!tenancy && !existing) throw ApiError.forbidden('No property relationship between this landlord and tenant');
  let thread = existing;
  if (!thread) {
    try {
      thread = await Thread.create({ tenant: t, landlord: l, property: tenancy.property });
    } catch (err) {
      if (err.code !== 11000) throw err;
      thread = await Thread.findOne({ tenant: t, landlord: l }); // lost a creation race
    }
  }
  return Thread.findById(thread._id).populate(POP).lean();
}

async function listThreads(user) {
  const filter = user.role === 'tenant' ? { tenant: user.id } : user.role === 'landlord' ? { landlord: user.id } : { _id: null };
  const threads = await Thread.find(filter).populate(POP).sort({ lastMessageAt: -1, updatedAt: -1 }).lean();
  return threads.map((t) => ({ ...t, unreadCount: user.role === 'tenant' ? t.unreadForTenant : t.unreadForLandlord }));
}

async function partners(user) {
  const Property = require('../models/Property');
  if (user.role === 'landlord') {
    const props = await Property.find({ landlord: user.id })
      .select('_id title tenants')
      .populate({ path: 'tenants', select: '_id name email role' })
      .lean();
    const map = new Map();
    for (const p of props)
      for (const t of p.tenants || []) {
        if (!map.has(String(t._id))) map.set(String(t._id), { kind: 'tenant', user: t, properties: [] });
        map.get(String(t._id)).properties.push({ _id: p._id, title: p.title });
      }
    return { role: user.role, partners: [...map.values()] };
  }
  const props = await Property.find({ tenants: user.id })
    .select('_id title landlord')
    .populate({ path: 'landlord', select: '_id name email role' })
    .lean();
  const map = new Map();
  for (const p of props) {
    if (!p.landlord) continue;
    if (!map.has(String(p.landlord._id))) map.set(String(p.landlord._id), { kind: 'landlord', user: p.landlord, properties: [] });
    map.get(String(p.landlord._id)).properties.push({ _id: p._id, title: p.title });
  }
  return { role: user.role, partners: [...map.values()] };
}

async function getMessages(user, threadId, { before, limit = 30 } = {}) {
  await requireThread(user.id, threadId);
  const q = { thread: threadId };
  if (before) q.createdAt = { $lt: new Date(before) };
  const items = await Message.find(q)
    .populate('from', 'name email')
    .populate('to', 'name email')
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(limit) || 30, 100))
    .lean();
  return items.reverse();
}

/** Shared by REST and sockets. Sender identity is ALWAYS the authenticated user. */
async function sendMessage(user, threadId, { body = '', attachments = [], clientMessageId }) {
  const text = String(body || '').trim();
  if (!text && !attachments.length) throw ApiError.badRequest('Message body or attachments required');
  if (text.length > 4000) throw ApiError.badRequest('Message is too long');
  if (attachments.length > 5 || attachments.some((a) => typeof a !== 'string' || !ATT_RE.test(a)))
    throw ApiError.badRequest('Invalid attachments');
  const thread = await requireThread(user.id, threadId);
  await assertCanTalk(thread);
  const to = otherOf(thread, user.id);

  let msg;
  try {
    msg = await Message.create({ thread: thread._id, from: user.id, to, body: text, attachments, clientMessageId });
  } catch (err) {
    if (err.code === 11000 && clientMessageId) {
      // retry of an already stored message: idempotent, no duplicates
      const dup = await Message.findOne({ thread: thread._id, from: user.id, clientMessageId })
        .populate('from', 'name email')
        .populate('to', 'name email')
        .lean();
      return { message: dup, duplicate: true };
    }
    throw err;
  }
  await Thread.bumpUnread(thread._id, roleIn(thread, to), text || '[attachment]');

  let deliveredAt = null;
  if (registry.isOnline(to)) {
    deliveredAt = new Date();
    await Message.updateOne({ _id: msg._id }, { $set: { deliveredAt } });
  }
  const full = await Message.findById(msg._id).populate('from', 'name email').populate('to', 'name email').lean();

  // one emission per user room: no duplicate delivery to sockets that also joined the thread room
  registry.emitToUser(to, 'message:new', full);
  registry.emitToUser(user.id, 'message:new', full);
  registry.emitToUser(to, 'thread:poke', { threadId: String(thread._id), from: user.id, at: new Date().toISOString() });
  if (deliveredAt) {
    const evt = { _id: msg._id, threadId: String(thread._id), deliveredAt };
    registry.emitToUser(to, 'message:delivered', evt);
    registry.emitToUser(user.id, 'message:delivered', evt);
  }
  await upsertMessageNotification(thread, user, to, text);
  return { message: full, duplicate: false };
}

// Collapses many messages in one thread into a single unread notification
async function upsertMessageNotification(thread, sender, to, text) {
  const preview = (text || 'Sent an attachment').slice(0, 120);
  const existing = await Notification.findOneAndUpdate(
    { recipient: to, type: 'new_message', relatedEntity: thread._id, isRead: false },
    { $set: { message: `${sender.name}: ${preview}` } },
    { new: true }
  );
  if (!existing) {
    await notifications.create({
      recipient: to,
      sender: sender.id,
      type: 'new_message',
      title: 'New message',
      message: `${sender.name}: ${preview}`,
      relatedEntity: thread._id,
      relatedEntityType: 'Thread',
    });
  }
}

async function markThreadRead(user, threadId) {
  const thread = await requireThread(user.id, threadId);
  const readAt = new Date();
  const r = await Message.updateMany({ thread: thread._id, to: user.id, readAt: null }, { $set: { readAt, deliveredAt: readAt } });
  await Thread.clearUnread(thread._id, roleIn(thread, user.id));
  await Notification.updateMany(
    { recipient: user.id, type: 'new_message', relatedEntity: thread._id, isRead: false },
    { $set: { isRead: true, readAt } }
  );
  const evt = { threadId: String(thread._id), readAt, readerId: user.id, count: r.modifiedCount };
  registry.emitToUser(otherOf(thread, user.id), 'message:read:bulk', evt);
  registry.emitToUser(user.id, 'message:read:bulk', evt);
  const io = registry.getIO();
  if (io) io.to(`thread:${thread._id}`).emit('message:read:bulk', evt);
  return evt;
}

async function markMessageRead(user, messageId) {
  const msg = await Message.findOne({ _id: messageId, to: user.id }); // recipient only
  if (!msg) throw ApiError.notFound('Message not found');
  if (!msg.readAt) {
    msg.readAt = new Date();
    if (!msg.deliveredAt) msg.deliveredAt = msg.readAt;
    await msg.save();
    const thread = await Thread.findById(msg.thread);
    const left = await Message.countDocuments({ thread: msg.thread, to: user.id, readAt: null });
    await Thread.updateOne(
      { _id: msg.thread },
      { $set: { [roleIn(thread, user.id) === 'tenant' ? 'unreadForTenant' : 'unreadForLandlord']: left } }
    );
    const evt = { _id: msg._id, threadId: String(msg.thread), readAt: msg.readAt, readerId: user.id };
    registry.emitToUser(msg.from, 'message:read', evt);
    registry.emitToUser(user.id, 'message:read', evt);
  }
  return msg.toObject();
}

async function markDelivered(user, messageId) {
  const msg = await Message.findOneAndUpdate(
    { _id: messageId, to: user.id, deliveredAt: null },
    { $set: { deliveredAt: new Date() } },
    { new: true }
  );
  if (msg) registry.emitToUser(msg.from, 'message:delivered', { _id: msg._id, threadId: String(msg.thread), deliveredAt: msg.deliveredAt });
  return msg;
}

/** When a user comes online, everything addressed to them counts as delivered. */
async function markAllDeliveredFor(userId) {
  const pending = await Message.find({ to: userId, deliveredAt: null }).select('_id from thread').lean();
  if (!pending.length) return 0;
  const deliveredAt = new Date();
  await Message.updateMany({ _id: { $in: pending.map((m) => m._id) } }, { $set: { deliveredAt } });
  for (const m of pending) registry.emitToUser(m.from, 'message:delivered', { _id: m._id, threadId: String(m.thread), deliveredAt });
  return pending.length;
}

async function unreadSummary(user) {
  const filter = user.role === 'tenant' ? { tenant: user.id } : { landlord: user.id };
  const field = user.role === 'tenant' ? 'unreadForTenant' : 'unreadForLandlord';
  const threads = await Thread.find(filter).select(field).lean();
  return {
    total: threads.reduce((n, t) => n + (t[field] || 0), 0),
    byThread: Object.fromEntries(threads.map((t) => [String(t._id), t[field] || 0])),
  };
}

module.exports = {
  requireThread,
  ensureThread,
  listThreads,
  partners,
  getMessages,
  sendMessage,
  markThreadRead,
  markMessageRead,
  markDelivered,
  markAllDeliveredFor,
  unreadSummary,
  isMember,
  otherOf,
};
