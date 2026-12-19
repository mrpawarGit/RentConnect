'use strict';
const Joi = require('joi');
const { objectId, idParam } = require('./common');

module.exports = {
  id: { params: idParam },
  ensure: {
    body: Joi.object({
      tenantId: objectId,
      landlordId: objectId,
      otherUserId: objectId,
      propertyId: objectId,
    }),
  },
  messages: { params: idParam, query: Joi.object({ before: Joi.date().iso(), limit: Joi.number().integer().min(1).max(100).default(30) }) },
  send: {
    params: idParam,
    body: Joi.object({
      body: Joi.string().max(4000).allow(''),
      attachments: Joi.array().items(Joi.string().max(300)).max(5).default([]),
      clientMessageId: Joi.string().max(64),
    }),
  },
};
