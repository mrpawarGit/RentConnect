'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/propertyService');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req.user, req.query);
  R.ok(res, items, 'Properties fetched', meta);
});
exports.get = asyncHandler(async (req, res) => R.ok(res, await svc.getById(req.user, req.params.id)));
exports.create = asyncHandler(async (req, res) => R.created(res, await svc.create(req.user, req.body, req), 'Property created'));
exports.update = asyncHandler(async (req, res) => R.ok(res, await svc.update(req.user, req.params.id, req.body, req), 'Property updated'));
exports.remove = asyncHandler(async (req, res) => {
  const r = await svc.remove(req.user, req.params.id, req);
  R.ok(res, r, r.archived ? 'Property archived' : 'Property deleted');
});
exports.reactivate = asyncHandler(async (req, res) =>
  R.ok(res, await svc.reactivate(req.user, req.params.id, req), 'Property reactivated')
);
exports.addTenant = asyncHandler(async (req, res) =>
  R.ok(res, await svc.addTenant(req.user, req.params.id, req.body, req), 'Tenant added')
);
exports.removeTenant = asyncHandler(async (req, res) =>
  R.ok(res, await svc.removeTenant(req.user, req.params.id, req.params.tenantId, req), 'Tenant removed')
);
exports.addImages = asyncHandler(async (req, res) =>
  R.ok(res, await svc.addImages(req.user, req.params.id, req.uploadedUrls || []), 'Images uploaded')
);
exports.adminSetStatus = asyncHandler(async (req, res) =>
  R.ok(res, await svc.adminSetStatus(req.user, req.params.id, req.body.status, req), 'Property status updated')
);
exports.myTenancies = asyncHandler(async (req, res) => R.ok(res, await svc.myTenancies(req.user.id)));
exports.landlordTenants = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.landlordTenants(req.user, req.query);
  R.ok(res, items, 'Tenants fetched', meta);
});
exports.tenantDetail = asyncHandler(async (req, res) => R.ok(res, await svc.tenantDetail(req.user, req.params.id)));
