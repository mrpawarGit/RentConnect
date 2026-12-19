'use strict';
const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const handler = (_req, res) => res.status(429).json({ success: false, message: 'Too many requests, please try again later', errors: [] });

const skip = () => env.isTest && process.env.ENABLE_RATE_LIMIT !== 'true';

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.API_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
  skip,
});
// Strict limiter for credential endpoints (login, register, forgot/reset password, refresh)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler,
  skip,
});

module.exports = { apiLimiter, authLimiter };
