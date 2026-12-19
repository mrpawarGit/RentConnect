'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/invoiceService');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.listPayments(req.user, req.query);
  R.ok(res, items, 'Payments fetched', meta);
});
exports.get = asyncHandler(async (req, res) => R.ok(res, await svc.getPayment(req.user, req.params.id)));
