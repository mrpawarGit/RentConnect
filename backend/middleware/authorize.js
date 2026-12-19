'use strict';
const ApiError = require('../utils/ApiError');
const { can } = require('../config/permissions');

const requireRole = (roles) => (req, _res, next) => {
  const list = Array.isArray(roles) ? roles : [roles];
  if (!req.user || !list.includes(req.user.role)) return next(ApiError.forbidden('Access denied'));
  return next();
};

/** authorize('invoice:create') - passes if the role holds ANY of the listed permissions. */
const authorize =
  (...permissions) =>
  (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!permissions.some((p) => can(req.user.role, p))) return next(ApiError.forbidden('Access denied'));
    return next();
  };

module.exports = { requireRole, authorize };
