'use strict';
/** '15m' -> ms. Supports s, m, h, d. */
function toMs(str) {
  const m = /^(\d+)\s*(s|m|h|d)$/.exec(String(str).trim());
  if (!m) throw new Error(`Invalid duration "${str}" (use e.g. 15m, 12h, 7d)`);
  const mult = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]];
  return Number(m[1]) * mult;
}
module.exports = { toMs };
