'use strict';
const os = require('os');
const JobRun = require('../models/JobRun');
const logger = require('../utils/logger');

const INSTANCE = `${os.hostname()}:${process.pid}`;
const STALE_LOCK_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 3;

/**
 * Runs fn exactly once per (job, runKey) across ALL app instances.
 * The unique index on JobRun is the lock. A failed run may be retried (up to MAX_ATTEMPTS);
 * a "running" lock left behind by a crashed instance is taken over after STALE_LOCK_MS.
 */
async function runExclusive(job, runKey, fn) {
  let run;
  try {
    run = await JobRun.create({ job, runKey, lockedBy: INSTANCE });
  } catch (err) {
    if (err.code !== 11000) throw err;
    run = await JobRun.findOneAndUpdate(
      {
        job,
        runKey,
        $or: [
          { status: 'failed', attempts: { $lt: MAX_ATTEMPTS } },
          { status: 'running', startedAt: { $lt: new Date(Date.now() - STALE_LOCK_MS) } },
        ],
      },
      { $set: { status: 'running', startedAt: new Date(), lockedBy: INSTANCE, error: null }, $inc: { attempts: 1 } },
      { new: true }
    );
    if (!run) {
      logger.debug('job skipped (already handled)', { job, runKey });
      return { skipped: true };
    }
  }
  const t0 = Date.now();
  try {
    const result = await fn();
    await JobRun.updateOne({ _id: run._id }, { $set: { status: 'succeeded', finishedAt: new Date(), result } });
    logger.info('job succeeded', { job, runKey, ms: Date.now() - t0, result });
    return { skipped: false, result };
  } catch (err) {
    await JobRun.updateOne(
      { _id: run._id },
      { $set: { status: 'failed', finishedAt: new Date(), error: String(err.message).slice(0, 500) } }
    );
    logger.error('job failed', { job, runKey, message: err.message });
    return { skipped: false, error: err.message };
  }
}

module.exports = { runExclusive, INSTANCE };
