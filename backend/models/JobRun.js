'use strict';
const mongoose = require('mongoose');

/**
 * One document per (job, runKey). The unique index is the distributed lock:
 * the instance that manages to insert the document owns that run.
 */
const JobRunSchema = new mongoose.Schema(
  {
    job: { type: String, required: true },
    runKey: { type: String, required: true },
    status: { type: String, enum: ['running', 'succeeded', 'failed'], default: 'running' },
    attempts: { type: Number, default: 1 },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date },
    result: { type: mongoose.Schema.Types.Mixed },
    error: { type: String },
    lockedBy: { type: String },
  },
  { timestamps: true }
);
JobRunSchema.index({ job: 1, runKey: 1 }, { unique: true });
JobRunSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 }); // keep 90 days of history

module.exports = mongoose.models.JobRun || mongoose.model('JobRun', JobRunSchema);
