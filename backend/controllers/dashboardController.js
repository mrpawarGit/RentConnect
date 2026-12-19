'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/dashboardService');

exports.admin = asyncHandler(async (_req, res) => R.ok(res, await svc.admin()));
exports.landlord = asyncHandler(async (req, res) => R.ok(res, await svc.landlord(req.user.id)));
exports.tenant = asyncHandler(async (req, res) => R.ok(res, await svc.tenant(req.user.id)));
