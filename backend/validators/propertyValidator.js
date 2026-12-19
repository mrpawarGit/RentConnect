'use strict';
const Joi = require('joi');
const { objectId, email, pagination, idParam } = require('./common');

const TYPES = ['apartment', 'house', 'condo', 'studio', 'room', 'commercial', 'other'];
const rentSettings = Joi.object({
  autoGenerate: Joi.boolean(),
  billingDay: Joi.number().integer().min(1).max(28),
  dueDaysAfterBilling: Joi.number().integer().min(0).max(60),
}).min(1);

const fields = {
  title: Joi.string().trim().min(2).max(150),
  address: Joi.string().trim().min(3).max(300),
  description: Joi.string().trim().max(3000).allow(''),
  propertyType: Joi.string().valid(...TYPES),
  rentAmount: Joi.number().min(0).max(100000000),
  bedrooms: Joi.number().integer().min(0).max(50),
  bathrooms: Joi.number().min(0).max(50),
  amenities: Joi.array().items(Joi.string().trim().max(60)).max(30),
};

module.exports = {
  id: { params: idParam },
  create: {
    body: Joi.object({
      ...fields,
      title: fields.title.required(),
      address: fields.address.required(),
      rentAmount: fields.rentAmount.required(),
      rentSettings,
      tenants: Joi.array().items(objectId).max(20), // legacy: initial tenants by id
    }),
  },
  update: { params: idParam, body: Joi.object({ ...fields, rentSettings }).min(1) },
  list: {
    query: Joi.object({
      ...pagination,
      q: Joi.string().trim().max(100),
      status: Joi.string().valid('available', 'occupied', 'inactive'),
      propertyType: Joi.string().valid(...TYPES),
      landlord: objectId,
      minRent: Joi.number().min(0),
      maxRent: Joi.number().min(0),
    }),
  },
  addTenant: { params: idParam, body: Joi.object({ email: email.required() }) },
  removeTenant: { params: Joi.object({ id: objectId.required(), tenantId: objectId.required() }) },
  adminStatus: { params: idParam, body: Joi.object({ status: Joi.string().valid('active', 'inactive').required() }) },
  tenantsList: { query: Joi.object({ ...pagination }) },
  tenantId: { params: Joi.object({ id: objectId.required() }) },
};
