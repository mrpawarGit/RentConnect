'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/invoiceService');
const { removeFiles } = require('../utils/fileUpload');

exports.create = asyncHandler(async (req, res) => R.created(res, await svc.create(req.user, req.body, req), 'Invoice created'));
exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req.user, req.query);
  R.ok(res, items, 'Invoices fetched', meta);
});
exports.get = asyncHandler(async (req, res) => R.ok(res, await svc.getById(req.user, req.params.id)));
exports.update = asyncHandler(async (req, res) => R.ok(res, await svc.update(req.user, req.params.id, req.body, req), 'Invoice updated'));
exports.claim = asyncHandler(async (req, res) => {
  try {
    const proof = (req.uploadedUrls || [])[0];
    R.created(res, await svc.submitClaim(req.user, req.params.id, req.body, proof, req), 'Payment claim submitted for verification');
  } catch (err) {
    removeFiles(req.files);
    throw err;
  }
});
exports.delayRequest = asyncHandler(async (req, res) =>
  R.ok(res, await svc.requestDelay(req.user, req.params.id, req.body, req), 'Delay requested')
);
exports.verify = asyncHandler(async (req, res) =>
  R.ok(res, await svc.verifyPayment(req.user, req.params.id, req.body, req), 'Payment verified')
);
exports.reject = asyncHandler(async (req, res) =>
  R.ok(res, await svc.rejectPayment(req.user, req.params.id, req.body, req), 'Payment rejected')
);
exports.approveDelay = asyncHandler(async (req, res) =>
  R.ok(res, await svc.decideDelay(req.user, req.params.id, true, req.body, req), 'Delay approved')
);
exports.rejectDelay = asyncHandler(async (req, res) =>
  R.ok(res, await svc.decideDelay(req.user, req.params.id, false, req.body, req), 'Delay rejected')
);
