'use strict';
const env = require('../config/env');
const RefreshToken = require('../models/RefreshToken');
const PasswordResetToken = require('../models/PasswordResetToken');
const Notification = require('../models/Notification');

async function run({ now = new Date() } = {}) {
  const graceCut = new Date(now - 24 * 3600 * 1000);
  const [rt, pr, nt] = await Promise.all([
    RefreshToken.deleteMany({ $or: [{ expiresAt: { $lt: now } }, { revokedAt: { $lt: graceCut } }] }), // keep fresh revocations for reuse detection
    PasswordResetToken.deleteMany({ $or: [{ expiresAt: { $lt: now } }, { usedAt: { $ne: null } }] }),
    Notification.deleteMany({ createdAt: { $lt: new Date(now - env.NOTIFICATION_RETENTION_DAYS * 86400000) } }),
  ]);
  return { refreshTokens: rt.deletedCount, resetTokens: pr.deletedCount, notifications: nt.deletedCount };
}
module.exports = { run };
