'use strict';
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('hex');

function signAccessToken(user) {
  return jwt.sign({ id: String(user._id || user.id), role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
}
const verifyAccessToken = (token) => jwt.verify(token, env.JWT_SECRET);

module.exports = { sha256, randomToken, signAccessToken, verifyAccessToken };
