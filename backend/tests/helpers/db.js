'use strict';
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

let replset;

/** In-memory single-node replica set so transactions are exercised in tests too. */
async function connect() {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(replset.getUri(), { dbName: 'rentconnect-test' });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
async function clear() {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
}
async function close() {
  await mongoose.disconnect();
  if (replset) await replset.stop();
}
module.exports = { connect, clear, close };
