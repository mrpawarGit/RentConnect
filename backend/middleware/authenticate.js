'use strict';
const jwt = require('jsonwebtoken');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/generateToken');
const User = require('../models/User');

/**
 * Verifies the access token AND re-loads the user, so suspended / deleted users and
 * tokens issued before a password change stop working immediately.
 */
async function resolveUser(req) {
  const header = req.header('Authorization');
  if (!header || !header.startsWith('Bearer ')) throw ApiError.unauthorized('No token, authorization denied');
  let decoded;
  try {
    decoded = verifyAccessToken(header.split(' ')[1]);
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      const e = ApiError.unauthorized('Access token expired');
      e.code = 'TOKEN_EXPIRED';
      throw e;
    }
    throw ApiError.unauthorized('Token is not valid');
  }
  const user = await User.findById(decoded.id).select('+password');
  if (!user) throw ApiError.unauthorized('Token is not valid');
  if (user.status !== 'active') throw ApiError.forbidden('Your account is not active');
  if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    throw ApiError.unauthorized('Password was changed, please log in again');
  }
  // req.user keeps the legacy { id, role } shape, plus a few safe fields
  req.user = {
    id: String(user._id),
    role: user.role,
    name: user.name,
    email: user.email,
    mustChangePassword: user.mustChangePassword,
  };
  return user;
}

const authenticate = asyncHandler(async (req, _res, next) => {
  await resolveUser(req);
  if (req.user.mustChangePassword) {
    const e = ApiError.forbidden('Password change required before continuing');
    e.code = 'PASSWORD_CHANGE_REQUIRED';
    throw e;
  }
  next();
});

/** For /auth/me, /auth/change-password, /auth/logout: usable while a password change is pending. */
const authenticateAllowPasswordChange = asyncHandler(async (req, _res, next) => {
  await resolveUser(req);
  next();
});

module.exports = { authenticate, authenticateAllowPasswordChange, resolveUser };
