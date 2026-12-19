'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/authService');

exports.register = asyncHandler(async (req, res) => R.created(res, await svc.register(req.body, req), 'Registration successful'));
exports.login = asyncHandler(async (req, res) => R.ok(res, await svc.login(req.body, req), 'Login successful'));
exports.refresh = asyncHandler(async (req, res) => R.ok(res, await svc.refresh(req.body.refreshToken, req), 'Token refreshed'));
exports.logout = asyncHandler(async (req, res) => {
  await svc.logout(req.body.refreshToken);
  R.ok(res, {}, 'Logged out');
});
exports.logoutAll = asyncHandler(async (req, res) => R.ok(res, await svc.logoutAll(req.user.id), 'Logged out from all sessions'));
exports.me = asyncHandler(async (req, res) => R.ok(res, { user: await svc.me(req.user.id) }));
exports.changePassword = asyncHandler(async (req, res) =>
  R.ok(res, await svc.changePassword(req.user.id, req.body, req), 'Password changed')
);
exports.forgotPassword = asyncHandler(async (req, res) => {
  const r = await svc.forgotPassword(req.body);
  R.ok(res, {}, r.message);
});
exports.resetPassword = asyncHandler(async (req, res) => R.ok(res, await svc.resetPassword(req.body), 'Password reset successful'));
