'use strict';
const ApiError = require('../utils/ApiError');

/**
 * validate({ body, query, params }) - Joi schemas. Unknown keys are STRIPPED, which gives
 * mass-assignment protection (a client can never inject `role`, `landlord`, `status`...).
 */
const validate = (schemas) => (req, _res, next) => {
  const errors = [];
  for (const part of ['params', 'query', 'body']) {
    const schema = schemas[part];
    if (!schema) continue;
    const { value, error } = schema.validate(req[part] || {}, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });
    if (error) {
      errors.push(...error.details.map((d) => ({ field: d.path.join('.'), location: part, message: d.message.replace(/"/g, '') })));
    } else if (part === 'query') {
      // Express 5 makes req.query read-only; keep compatibility by defining a plain property
      Object.defineProperty(req, 'query', { value, writable: true, configurable: true, enumerable: true });
    } else {
      req[part] = value;
    }
  }
  if (errors.length) return next(new ApiError(400, 'Validation failed', errors));
  return next();
};

module.exports = validate;
