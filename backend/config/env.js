'use strict';
require('dotenv').config({ quiet: true });
const Joi = require('joi');

const schema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(5000),
  MONGO_URI: Joi.string().required(),
  JWT_SECRET: Joi.string().min(16).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  RESET_TOKEN_TTL_MINUTES: Joi.number().integer().min(5).default(30),
  BCRYPT_ROUNDS: Joi.number().integer().min(4).max(15).default(10),
  CLIENT_URL: Joi.string().default('http://localhost:3000'),
  TRUST_PROXY: Joi.number().integer().min(0).default(1),
  ADMIN_NAME: Joi.string().default('System Admin'),
  ADMIN_EMAIL: Joi.string().email().default('admin@email.com'),
  ADMIN_PASSWORD: Joi.string().default('123456'),
  UPLOAD_DIR: Joi.string().default('uploads'),
  MAX_FILE_SIZE: Joi.number()
    .integer()
    .default(5 * 1024 * 1024),
  INVOICE_GENERATION_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
  OVERDUE_CHECK_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
  JOBS_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
  INVOICE_GENERATION_CRON: Joi.string().default('0 1 * * *'),
  OVERDUE_CHECK_CRON: Joi.string().default('0 2 * * *'),
  REMINDER_CRON: Joi.string().default('0 8 * * *'),
  CLEANUP_CRON: Joi.string().default('30 3 * * *'),
  JOB_TIMEZONE: Joi.string().default('UTC'),
  REMINDER_DAYS_BEFORE_DUE: Joi.number().integer().min(0).default(3),
  NOTIFICATION_RETENTION_DAYS: Joi.number().integer().min(1).default(90),
  AUTH_RATE_LIMIT_MAX: Joi.number().integer().default(20),
  API_RATE_LIMIT_MAX: Joi.number().integer().default(300),
  LOG_LEVEL: Joi.string().valid('error', 'warn', 'info', 'http', 'debug').default('info'),
  EXTRA_CORS_ORIGINS: Joi.string().allow('').default(''),
}).unknown(true);

const { value, error } = schema.validate(process.env, { abortEarly: false });
if (error) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:\n' + error.details.map((d) => ' - ' + d.message).join('\n'));
  throw new Error('Invalid environment configuration');
}
if (value.NODE_ENV === 'production' && value.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

module.exports = Object.freeze({
  ...value,
  isProd: value.NODE_ENV === 'production',
  isTest: value.NODE_ENV === 'test',
});
