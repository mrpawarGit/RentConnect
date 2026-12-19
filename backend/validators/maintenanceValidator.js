'use strict';
const Joi = require('joi');
const { objectId, pagination, idParam } = require('./common');

const CATEGORIES = ['plumbing', 'electrical', 'hvac', 'appliances', 'general', 'structural', 'pest', 'other'];
const URGENCY = ['low', 'medium', 'high', 'emergency'];
const STATUS = ['pending', 'reviewed', 'scheduled', 'in_progress', 'completed', 'cancelled'];

module.exports = {
  id: { params: idParam },
  create: {
    body: Joi.object({
      propertyId: objectId.required(),
      category: Joi.string()
        .valid(...CATEGORIES)
        .required(),
      urgency: Joi.string()
        .valid(...URGENCY)
        .default('low'),
      description: Joi.string().trim().min(5).max(3000).required(),
    }),
  },
  list: {
    query: Joi.object({
      ...pagination,
      status: Joi.string().valid(...STATUS),
      urgency: Joi.string().valid(...URGENCY),
      category: Joi.string().valid(...CATEGORIES),
      property: objectId,
      tenant: objectId,
      open: Joi.boolean(),
    }),
  },
  status: {
    params: idParam,
    body: Joi.object({
      status: Joi.string()
        .valid(...STATUS)
        .required(),
      note: Joi.string().trim().max(1000).allow(''),
      resolutionNotes: Joi.string().trim().max(2000).allow(''),
    }),
  },
  comment: { params: idParam, body: Joi.object({ note: Joi.string().trim().min(1).max(1000).required() }) },
  assign: {
    params: idParam,
    body: Joi.object({
      name: Joi.string().trim().min(2).max(100).required(),
      contact: Joi.string().trim().max(100).allow(''),
      scheduledFor: Joi.date().iso(),
    }),
  },
};
