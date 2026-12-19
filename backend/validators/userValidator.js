'use strict';
const Joi = require('joi');
const { email, password, pagination, idParam } = require('./common');

module.exports = {
  id: { params: idParam },
  list: {
    query: Joi.object({
      ...pagination,
      q: Joi.string().trim().max(100),
      role: Joi.string().valid('admin', 'landlord', 'tenant'),
      status: Joi.string().valid('active', 'suspended', 'inactive'),
    }),
  },
  create: {
    body: Joi.object({
      name: Joi.string().trim().min(2).max(100).required(),
      email: email.required(),
      password: password.required(),
      role: Joi.string().valid('landlord', 'tenant').required(), // admins only come from the seeder
      phone: Joi.string().trim().max(30).allow(''),
    }),
  },
  update: {
    params: idParam,
    body: Joi.object({
      name: Joi.string().trim().min(2).max(100),
      email,
      phone: Joi.string().trim().max(30).allow(''),
      contactInfo: Joi.string().max(500).allow(''),
    }).min(1),
  },
  status: { params: idParam, body: Joi.object({ status: Joi.string().valid('active', 'suspended', 'inactive').required() }) },
  role: { params: idParam, body: Joi.object({ role: Joi.string().valid('landlord', 'tenant').required() }) },
  profile: {
    body: Joi.object({
      name: Joi.string().trim().min(2).max(100),
      phone: Joi.string().trim().max(30).allow(''),
      contactInfo: Joi.string().max(500).allow(''),
    }).min(1),
  },
};

const Joi2 = require('joi');
const { objectId: oid2, pagination: pg2, dateRange: dr2 } = require('./common');
module.exports.auditLogs = {
  query: Joi2.object({
    ...pg2,
    ...dr2,
    actor: oid2,
    entityId: oid2,
    action: Joi2.string().max(60),
    entityType: Joi2.string().max(40),
  }),
};

const Joi3 = require('joi');
const c3 = require('./common');
module.exports.ownerRequest = {
  body: Joi3.object({
    name: Joi3.string().trim().min(2).max(100).required(),
    email: c3.email.required(),
    phone: Joi3.string().trim().max(30).allow(''),
    propertyCount: Joi3.number().integer().min(0).max(100000),
    message: Joi3.string().trim().max(1000).allow(''),
  }),
};
module.exports.ownerRequestList = {
  query: Joi3.object({ ...c3.pagination, status: Joi3.string().valid('pending', 'approved', 'rejected') }),
};
module.exports.ownerRequestReject = { params: c3.idParam, body: Joi3.object({ reason: Joi3.string().trim().min(3).max(500).required() }) };
