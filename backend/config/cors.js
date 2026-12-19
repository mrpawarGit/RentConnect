'use strict';
const env = require('./env');

/**
 * Allowed origins = CLIENT_URL (comma separated) + EXTRA_CORS_ORIGINS.
 * The previously hard-coded Vercel URL must now be supplied via env.
 */
function getAllowedOrigins() {
  const list = `${env.CLIENT_URL},${env.EXTRA_CORS_ORIGINS}`
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return [...new Set(list)];
}

const origins = getAllowedOrigins();

const corsOptions = {
  origin(origin, cb) {
    // non-browser clients (curl, server-to-server, tests) send no Origin header
    if (!origin || origins.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

module.exports = { corsOptions, origins };
