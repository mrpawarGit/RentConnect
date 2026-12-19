'use strict';
const mongoose = require('mongoose');

/**
 * Runs fn(session) inside a MongoDB transaction when the deployment supports
 * it (replica set / mongos). On a standalone mongod, transactions are not
 * available, so fn runs with session = null; callers must then rely on the
 * ordered, idempotent writes they perform (documented in DATABASE_DESIGN.md).
 */
let transactionsSupported = null;

async function detectSupport() {
  if (transactionsSupported !== null) return transactionsSupported;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch (_) {
    transactionsSupported = false;
  }
  return transactionsSupported;
}

async function withTransaction(fn) {
  if (!(await detectSupport())) return fn(null);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

withTransaction._reset = () => {
  transactionsSupported = null;
};
module.exports = { withTransaction };
