'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const users = require('../services/userService');

exports.listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await users.list(req.query);
  R.ok(res, items, 'Users fetched', meta);
});
exports.getUser = asyncHandler(async (req, res) => R.ok(res, await users.getById(req.params.id)));
exports.createUser = asyncHandler(async (req, res) => R.created(res, await users.create(req.body, req.user, req), 'User created'));
exports.updateUser = asyncHandler(async (req, res) =>
  R.ok(res, await users.update(req.params.id, req.body, req.user, req), 'User updated')
);
exports.setStatus = asyncHandler(async (req, res) =>
  R.ok(res, await users.setStatus(req.params.id, req.body.status, req.user, req), 'User status updated')
);
exports.setRole = asyncHandler(async (req, res) =>
  R.ok(res, await users.setRole(req.params.id, req.body.role, req.user, req), 'User role updated')
);
