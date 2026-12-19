'use strict';
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const env = require('../config/env');
const { removeFiles } = require('../utils/fileUpload');

function normalize(err) {
  if (err instanceof ApiError) return err;
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return new ApiError(status, err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file is too large' : `Upload error: ${err.message}`);
  }
  if (err instanceof jwt.JsonWebTokenError) return ApiError.unauthorized('Token is not valid');
  if (err instanceof mongoose.Error.ValidationError) {
    return new ApiError(
      400,
      'Validation failed',
      Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }))
    );
  }
  if (err instanceof mongoose.Error.CastError) return ApiError.badRequest(`Invalid ${err.path}`);
  if (err && err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return ApiError.conflict(`Duplicate value${fields.length ? ` for ${fields.join(', ')}` : ''}`);
  }
  if (err && err.type === 'entity.too.large') return new ApiError(413, 'Request body too large');
  if (err && err.type === 'entity.parse.failed') return ApiError.badRequest('Malformed JSON body');
  if (err && err.message === 'CORS_ORIGIN_DENIED') return ApiError.forbidden('Origin not allowed');
  return null;
}

// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, _next) => {
  if (Array.isArray(req.files) && req.files.length) removeFiles(req.files); // never keep uploads from failed requests
  const known = normalize(err);
  if (known) {
    if (known.statusCode >= 500) logger.error('API error', { path: req.originalUrl, message: known.message });
    const body = { success: false, message: known.message, errors: known.errors || [] };
    if (known.code) body.code = known.code;
    return res.status(known.statusCode).json(body);
  }
  // Unknown / programmer error: log fully, never leak internals
  logger.error('Unhandled error', { path: req.originalUrl, method: req.method, message: err && err.message, stack: err && err.stack });
  const body = { success: false, message: 'Internal Server Error', errors: [] };
  if (!env.isProd) body.debug = err && err.message;
  return res.status(500).json(body);
};
