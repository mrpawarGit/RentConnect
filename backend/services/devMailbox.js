'use strict';
/**
 * Development-only "mailbox" so password-reset links can be inspected locally without an
 * email provider. It is an in-memory ring buffer: nothing is written to disk or logs, and
 * it is permanently disabled when NODE_ENV=production.
 */
const env = require('../config/env');
const box = [];

module.exports = {
  enabled: () => !env.isProd,
  push(entry) {
    if (env.isProd) return;
    box.push({ at: new Date().toISOString(), ...entry });
    if (box.length > 50) box.shift();
  },
  list: () => (env.isProd ? [] : [...box].reverse()),
  clear: () => {
    box.length = 0;
  },
};
