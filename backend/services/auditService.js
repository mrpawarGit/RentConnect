'use strict';
const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

const SENSITIVE = /pass(word)?|token|secret|hash/i;
function scrub(obj, depth = 0) {
  if (obj == null || depth > 4) return obj;
  if (Array.isArray(obj)) return obj.map((v) => scrub(v, depth + 1));
  if (obj instanceof Date) return obj;
  if (typeof obj === 'object' && !obj._bsontype) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = SENSITIVE.test(k) ? '[REDACTED]' : scrub(v, depth + 1);
    return out;
  }
  return obj;
}

/**
 * record({ actor, action, entityType, entityId, changes, req })
 * actor: { id, role } (req.user). Never throws: auditing must not break the business operation,
 * but a failure is logged loudly.
 */
async function record({ actor, action, entityType, entityId, changes, req, session }) {
  try {
    const doc = {
      actor: actor && (actor.id || actor._id),
      actorRole: actor && actor.role,
      action,
      entityType,
      entityId,
      changes: scrub(changes),
      ipAddress: req && (req.ip || req.socket?.remoteAddress),
      userAgent: req && req.get && req.get('user-agent'),
    };
    await AuditLog.create([doc], session ? { session } : undefined);
  } catch (err) {
    logger.error('Failed to write audit log', { action, entityType, message: err.message });
  }
}

async function list(query) {
  const { paginate } = require('../utils/pagination');
  const filter = {};
  if (query.actor) filter.actor = query.actor;
  if (query.action) filter.action = query.action;
  if (query.entityType) filter.entityType = query.entityType;
  if (query.entityId) filter.entityId = query.entityId;
  if (query.from || query.to) filter.createdAt = { ...(query.from ? { $gte: query.from } : {}), ...(query.to ? { $lte: query.to } : {}) };
  return paginate(AuditLog, filter, query, { sortable: ['createdAt', 'action'], defaultSort: '-createdAt' }, (q) =>
    q.populate('actor', 'name email role')
  );
}

module.exports = { record, list };
