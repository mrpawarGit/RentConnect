'use strict';
const Joi = require('joi');
const { objectId, dateRange, idParam } = require('./common');

module.exports = {
  report: {
    query: Joi.object({
      ...dateRange,
      format: Joi.string().valid('json', 'csv', 'xlsx', 'pdf').default('json'),
      status: Joi.string().valid('unpaid', 'pending_verification', 'paid', 'overdue', 'delayed', 'pending', 'verified', 'rejected'),
      landlord: objectId, // honoured for admins only
    }),
  },
  document: { params: idParam, query: Joi.object({ type: Joi.string().valid('invoice', 'receipt').default('invoice') }) },
};
