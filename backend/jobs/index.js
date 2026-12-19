'use strict';
const cron = require('node-cron');
const env = require('../config/env');
const logger = require('../utils/logger');
const { runExclusive } = require('./jobRunner');
const invoiceGeneration = require('./invoiceGenerationJob');
const overdue = require('./overdueInvoiceJob');
const notificationJob = require('./notificationJob');
const cleanup = require('./cleanupJob');

const dayKey = () => invoiceGeneration.runKey();
const tasks = [];

function schedule(name, expr, enabled, keyFn, fn) {
  if (!enabled) {
    logger.info(`job disabled: ${name}`);
    return;
  }
  if (!cron.validate(expr)) throw new Error(`Invalid cron expression for ${name}: ${expr}`);
  // runExclusive never throws into cron and never blocks the event loop synchronously;
  // the work runs asynchronously on the same process without holding up HTTP requests.
  tasks.push(
    cron.schedule(
      expr,
      () => {
        runExclusive(name, keyFn(), fn).catch((e) => logger.error('job crashed', { name, message: e.message }));
      },
      { timezone: env.JOB_TIMEZONE }
    )
  );
  logger.info(`job scheduled: ${name} (${expr}, tz ${env.JOB_TIMEZONE})`);
}

function start() {
  if (!env.JOBS_ENABLED) {
    logger.info('background jobs disabled (JOBS_ENABLED=false)');
    return;
  }
  schedule('invoice-generation', env.INVOICE_GENERATION_CRON, env.INVOICE_GENERATION_ENABLED, dayKey, () => invoiceGeneration.run());
  schedule('overdue-check', env.OVERDUE_CHECK_CRON, env.OVERDUE_CHECK_ENABLED, dayKey, () => overdue.run());
  schedule('reminders', env.REMINDER_CRON, true, dayKey, () => notificationJob.run());
  schedule('cleanup', env.CLEANUP_CRON, true, dayKey, () => cleanup.run());
}
const stop = () => {
  tasks.splice(0).forEach((t) => t.stop());
};

module.exports = { start, stop, runExclusive };
