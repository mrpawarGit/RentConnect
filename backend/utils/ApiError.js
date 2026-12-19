'use strict';
class ApiError extends Error {
  constructor(statusCode, message, errors = [], code) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
  static badRequest(msg = 'Bad request', errors) {
    return new ApiError(400, msg, errors);
  }
  static unauthorized(msg = 'Authentication required') {
    return new ApiError(401, msg);
  }
  static forbidden(msg = 'You do not have permission to perform this action') {
    return new ApiError(403, msg);
  }
  static notFound(msg = 'Resource not found') {
    return new ApiError(404, msg);
  }
  static conflict(msg = 'Conflict') {
    return new ApiError(409, msg);
  }
  static unprocessable(msg = 'Unprocessable request', errors) {
    return new ApiError(422, msg, errors);
  }
  static tooMany(msg = 'Too many requests') {
    return new ApiError(429, msg);
  }
}
module.exports = ApiError;
