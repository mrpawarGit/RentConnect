'use strict';
const Joi = require('joi');
const { objectId, pagination, idParam, dateRange } = require('./common');

const ym = Joi.string()
  .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
  .messages({ 'string.pattern.base': 'billingMonth must be YYYY-MM' });
const METHODS = ['cash', 'bank_transfer', 'upi', 'cheque', 'other'];

module.exports = {
  id: { params: idParam },
  create: {
    body: Joi.object({
      tenantId: objectId.required(),
      propertyId: objectId.required(),
      amount: Joi.number().min(0).max(100000000),
      currency: Joi.string().trim().uppercase().length(3),
      billingMonth: ym,
      periodStart: Joi.date().iso(),
      periodEnd: Joi.date().iso(),
      dueDate: Joi.date().iso().required(),
      notes: Joi.string().max(1000).allow(''),
    }).or('billingMonth', 'periodStart'),
  },
  update: {
    params: idParam,
    body: Joi.object({
      amount: Joi.number().min(0).max(100000000),
      dueDate: Joi.date().iso(),
      notes: Joi.string().max(1000).allow(''),
      status: Joi.string().valid('unpaid', 'overdue', 'paid'), // admin only (enforced in service)
      reason: Joi.string().max(500),
    }).min(1),
  },
  list: {
    query: Joi.object({
      ...pagination,
      ...dateRange,
      status: Joi.string().valid('unpaid', 'pending_verification', 'paid', 'overdue', 'delayed'),
      property: objectId,
      tenant: objectId,
      landlord: objectId,
      billingMonth: ym,
    }),
  },
  claim: {
    params: idParam,
    body: Joi.object({
      method: Joi.string()
        .valid(...METHODS)
        .default('other'),
      transactionReference: Joi.string().trim().max(120).allow(''),
      note: Joi.string().max(500).allow(''),
    }),
  },
  delayRequest: {
    params: idParam,
    body: Joi.object({
      reason: Joi.string().trim().min(3).max(1000).required(),
      requestedDueDate: Joi.date().iso(),
    }),
  },
  verify: { params: idParam, body: Joi.object({ note: Joi.string().max(500).allow('') }) },
  reject: { params: idParam, body: Joi.object({ reason: Joi.string().trim().min(3).max(500).required() }) },
  approveDelay: {
    params: idParam,
    body: Joi.object({
      approvedDueDate: Joi.date().iso(),
      note: Joi.string().max(500).allow(''),
    }),
  },
  rejectDelay: { params: idParam, body: Joi.object({ note: Joi.string().max(500).allow('') }) },
  paymentList: { query: Joi.object({ ...pagination, status: Joi.string().valid('pending', 'verified', 'rejected'), invoice: objectId }) },
};
