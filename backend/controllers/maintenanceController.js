'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/maintenanceService');

exports.create = asyncHandler(async (req, res) =>
  R.created(res, await svc.create(req.user, req.body, req.uploadedUrls || [], req), 'Maintenance request created')
);
exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req.user, req.query);
  R.ok(res, items, 'Maintenance requests fetched', meta);
});
exports.get = asyncHandler(async (req, res) => R.ok(res, await svc.getById(req.user, req.params.id)));
exports.updateStatus = asyncHandler(async (req, res) =>
  R.ok(res, await svc.updateStatus(req.user, req.params.id, req.body, req), 'Status updated')
);
exports.comment = asyncHandler(async (req, res) =>
  R.ok(res, await svc.addComment(req.user, req.params.id, req.body, req), 'Comment added')
);
exports.assign = asyncHandler(async (req, res) => R.ok(res, await svc.assign(req.user, req.params.id, req.body, req), 'Task assigned'));
