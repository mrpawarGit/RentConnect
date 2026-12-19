'use strict';
const http = require('http');
const env = require('./config/env');
const logger = require('./utils/logger');
const connectDB = require('./config/db');
const app = require('./app');

let server;

async function start() {
  // Connect BEFORE accepting traffic (previously the server started while the DB was still connecting)
  await connectDB();
  server = http.createServer(app);
  require('./sockets/socketServer').attach(server);
  server.listen(env.PORT, '0.0.0.0', () => logger.info(`Server listening on port ${env.PORT} (${env.NODE_ENV})`));
  require('./jobs').start();
  return server;
}

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down`);
  const timer = setTimeout(() => process.exit(1), 10000);
  timer.unref();
  require('./jobs').stop();
  if (server) await new Promise((r) => server.close(r));
  await require('mongoose').disconnect();
  process.exit(0);
}
['SIGTERM', 'SIGINT'].forEach((s) => process.on(s, () => shutdown(s)));

if (require.main === module) {
  start().catch((err) => {
    logger.error('Failed to start server', { message: err.message });
    process.exit(1);
  });
}
module.exports = { start };
