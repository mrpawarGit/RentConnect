'use strict';
const winston = require('winston');

const REDACT_KEYS = /pass(word)?|token|secret|authorization|cookie|transactionreference|proof/i;

function redact(value, depth = 0) {
  if (depth > 5 || value == null) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (typeof value === 'object' && !(value instanceof Date) && !(value instanceof Error)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = REDACT_KEYS.test(k) ? '[REDACTED]' : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

// Must mutate `info` in place: winston keeps its internal Symbol(level)/Symbol(message) on that very object,
// and returning a fresh object makes the transport silently drop the line.
const redactFormat = winston.format((info) => {
  for (const key of Object.keys(info)) {
    if (key === 'level' || key === 'message' || key === 'timestamp') continue;
    info[key] = REDACT_KEYS.test(key) ? '[REDACTED]' : redact(info[key]);
  }
  return info;
})();

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (isProd ? 'info' : 'debug'),
  silent: isTest && process.env.LOG_IN_TESTS !== 'true',
  format: isProd
    ? winston.format.combine(winston.format.timestamp(), redactFormat, winston.format.json())
    : winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp({ format: 'HH:mm:ss' }),
        redactFormat,
        winston.format.printf(({ level, message, timestamp, ...meta }) => {
          const rest = Object.keys(meta).length ? ' ' + JSON.stringify(meta) : '';
          return `${timestamp} ${level}: ${message}${rest}`;
        })
      ),
  transports: [new winston.transports.Console()],
});

logger.redact = redact;
module.exports = logger;
