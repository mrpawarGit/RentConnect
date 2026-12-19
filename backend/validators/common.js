'use strict';
const Joi = require('joi');
const { isValidId } = require('../utils/objectId');

const objectId = Joi.string()
  .custom((v, h) => (isValidId(v) ? v : h.error('any.invalid')), 'ObjectId')
  .messages({ 'any.invalid': '{{#label}} must be a valid id' });
const idParam = Joi.object({ id: objectId.required() });
const email = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } })
  .max(254);
// bcrypt only uses the first 72 bytes
const password = Joi.string()
  .min(8)
  .max(72)
  .pattern(/[A-Za-z]/)
  .pattern(/\d/)
  .messages({
    'string.pattern.base': 'Password must contain at least one letter and one number',
  });
const pagination = {
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sort: Joi.string().max(60),
};
const dateRange = { from: Joi.date().iso(), to: Joi.date().iso().min(Joi.ref('from')) };

module.exports = { objectId, idParam, email, password, pagination, dateRange };
