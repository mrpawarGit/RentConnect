'use strict';
const { verifyAccessToken } = require('../utils/generateToken');
const User = require('../models/User');
const logger = require('../utils/logger');

/** Verifies the JWT AND the live account state. Identity on the socket comes only from here. */
module.exports = async (socket, next) => {
  try {
    const raw = socket.handshake.auth?.token || socket.handshake.headers?.authorization || '';
    const token = String(raw).replace(/^Bearer\s+/i, '');
    if (!token) return next(new Error('Unauthorized'));
    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.id).select('name role status mustChangePassword passwordChangedAt');
    if (!user || user.status !== 'active' || user.mustChangePassword) return next(new Error('Unauthorized'));
    if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) return next(new Error('Unauthorized'));
    socket.user = { id: String(user._id), role: user.role, name: user.name };
    return next();
  } catch (err) {
    logger.warn('Socket auth rejected', { reason: err.name });
    return next(new Error('Unauthorized'));
  }
};
