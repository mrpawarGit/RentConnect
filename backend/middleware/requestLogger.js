'use strict';
const logger = require('../utils/logger');

module.exports = (req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    // originalUrl may contain tokens in odd clients; log path only (no query string)
    logger.http('request', {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Date.now() - start,
      user: req.user && req.user.id,
    });
  });
  next();
};
