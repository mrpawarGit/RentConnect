'use strict';
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { toMs } = require('../utils/duration');
const { sha256, randomToken, signAccessToken } = require('../utils/generateToken');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const PasswordResetToken = require('../models/PasswordResetToken');
const audit = require('./auditService');
const notifications = require('./notificationService');
const devMailbox = require('./devMailbox');
const logger = require('../utils/logger');

const refreshTtlMs = () => toMs(env.JWT_REFRESH_EXPIRES_IN);

async function issueTokens(user, ctx = {}, family) {
  const refreshToken = randomToken();
  await RefreshToken.create({
    user: user._id,
    tokenHash: sha256(refreshToken),
    family: family || randomToken(16),
    expiresAt: new Date(Date.now() + refreshTtlMs()),
    userAgent: ctx.userAgent,
    ipAddress: ctx.ip,
  });
  const accessToken = signAccessToken(user);
  // `token` is the legacy field name the existing frontend reads
  return { accessToken, refreshToken, token: accessToken, tokenType: 'Bearer', expiresIn: env.JWT_ACCESS_EXPIRES_IN };
}

const ctxOf = (req) => ({ ip: req && req.ip, userAgent: req && req.get && req.get('user-agent') });

async function register({ name, email, password, phone }, req) {
  if (await User.exists({ email })) throw ApiError.conflict('User already exists');
  let user;
  try {
    // role is ALWAYS tenant here; the validator also strips any client-supplied role
    user = await User.create({ name, email, password, phone, role: 'tenant' });
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('User already exists');
    throw err;
  }
  const tokens = await issueTokens(user, ctxOf(req));

  const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').limit(20).lean();
  await notifications.createMany(
    admins.map((a) => ({
      recipient: a._id,
      sender: user._id,
      type: 'user_registered',
      title: 'New tenant registered',
      message: `${user.name} registered as a tenant`,
      relatedEntity: user._id,
      relatedEntityType: 'User',
    }))
  );
  return { user: user.toSafeJSON(), ...tokens };
}

async function login({ email, password }, req) {
  const user = await User.findOne({ email }).select('+password');
  // identical error for unknown email and wrong password (no account enumeration)
  const valid = user ? await user.comparePassword(password) : false;
  if (!valid) {
    logger.warn('Failed login attempt', { ip: req && req.ip });
    throw ApiError.unauthorized('Invalid credentials');
  }
  if (user.status === 'suspended') throw ApiError.forbidden('Your account has been suspended. Contact support.');
  if (user.status !== 'active') throw ApiError.forbidden('Your account is inactive. Contact support.');

  user.lastLoginAt = new Date();
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: user.lastLoginAt } });
  const tokens = await issueTokens(user, ctxOf(req));
  if (user.role === 'admin') {
    await audit.record({ actor: { id: user._id, role: 'admin' }, action: 'admin.login', entityType: 'User', entityId: user._id, req });
  }
  return { user: user.toSafeJSON(), mustChangePassword: user.mustChangePassword, ...tokens };
}

async function refresh(rawToken, req) {
  const hash = sha256(rawToken);
  // Atomic claim: only one concurrent request can rotate a given token
  const claimed = await RefreshToken.findOneAndUpdate(
    { tokenHash: hash, revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { revokedAt: new Date() } },
    { new: true }
  );
  if (!claimed) {
    const existing = await RefreshToken.findOne({ tokenHash: hash });
    if (existing && existing.revokedAt) {
      // A revoked token is being replayed: assume theft, kill the whole rotation chain
      await RefreshToken.updateMany({ family: existing.family, revokedAt: null }, { $set: { revokedAt: new Date() } });
      logger.warn('Refresh token reuse detected', { user: String(existing.user) });
    }
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }
  const user = await User.findById(claimed.user);
  if (!user || user.status !== 'active') throw ApiError.unauthorized('Invalid or expired refresh token');
  const tokens = await issueTokens(user, ctxOf(req), claimed.family);
  await RefreshToken.updateOne({ _id: claimed._id }, { $set: { replacedByHash: sha256(tokens.refreshToken) } });
  return { user: user.toSafeJSON(), ...tokens };
}

async function logout(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateOne({ tokenHash: sha256(rawToken), revokedAt: null }, { $set: { revokedAt: new Date() } });
}

async function logoutAll(userId) {
  const r = await RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  return { revoked: r.modifiedCount };
}

async function me(userId) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.unauthorized();
  return user.toSafeJSON();
}

async function changePassword(userId, { currentPassword, newPassword }, req) {
  const user = await User.findById(userId).select('+password');
  if (!user || !(await user.comparePassword(currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  if (currentPassword === newPassword) throw ApiError.badRequest('New password must be different from the current password');
  user.password = newPassword;
  user.mustChangePassword = false;
  await user.save(); // pre-save hook hashes and stamps passwordChangedAt
  await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  if (user.role === 'admin') {
    await audit.record({
      actor: { id: user._id, role: 'admin' },
      action: 'admin.password_changed',
      entityType: 'User',
      entityId: user._id,
      req,
    });
  }
  // brand-new session (old tokens were just invalidated)
  return { user: user.toSafeJSON(), ...(await issueTokens(user, ctxOf(req))) };
}

const GENERIC_FORGOT = 'If an account exists for that email, a password reset link has been sent';

async function forgotPassword({ email }) {
  const user = await User.findOne({ email, status: 'active' });
  if (user) {
    await PasswordResetToken.deleteMany({ user: user._id, usedAt: null }); // only the newest link works
    const raw = randomToken(32);
    await PasswordResetToken.create({
      user: user._id,
      tokenHash: sha256(raw),
      expiresAt: new Date(Date.now() + env.RESET_TOKEN_TTL_MINUTES * 60000),
    });
    const base = env.CLIENT_URL.split(',')[0].trim().replace(/\/$/, '');
    // Development only: no email provider needed. Never logged, never returned by the API.
    devMailbox.push({ to: user.email, type: 'password_reset', link: `${base}/reset-password?token=${raw}`, token: raw });
  }
  return { message: GENERIC_FORGOT };
}

async function resetPassword({ token, newPassword }) {
  const rec = await PasswordResetToken.findOneAndUpdate(
    { tokenHash: sha256(token), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } }, // single use, claimed atomically
    { new: true }
  );
  if (!rec) throw ApiError.badRequest('Reset token is invalid or has expired');
  const user = await User.findById(rec.user).select('+password');
  if (!user || user.status !== 'active') throw ApiError.badRequest('Reset token is invalid or has expired');
  user.password = newPassword;
  user.mustChangePassword = false;
  await user.save();
  await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  return { reset: true };
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  me,
  changePassword,
  forgotPassword,
  resetPassword,
  issueTokens,
  GENERIC_FORGOT,
};
