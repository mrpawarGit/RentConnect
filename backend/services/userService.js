'use strict';
const ApiError = require('../utils/ApiError');
const { paginate, escapeRegex } = require('../utils/pagination');
const User = require('../models/User');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const RefreshToken = require('../models/RefreshToken');
const AuditLog = require('../models/AuditLog');
const audit = require('./auditService');
const registry = require('../utils/socketRegistry');
const notifications = require('./notificationService');

const revokeSessions = (userId) => RefreshToken.updateMany({ user: userId, revokedAt: null }, { $set: { revokedAt: new Date() } });

async function otherActiveAdmins(excludeId) {
  return User.countDocuments({ role: 'admin', status: 'active', _id: { $ne: excludeId } });
}

async function list(query) {
  const filter = {};
  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  return paginate(User, filter, query, { sortable: ['createdAt', 'name', 'email', 'lastLoginAt'], defaultSort: '-createdAt' });
}

async function getById(id) {
  const user = await User.findById(id).lean();
  if (!user) throw ApiError.notFound('User not found');
  const [properties, activeTenancies, activity] = await Promise.all([
    user.role === 'landlord' ? Property.countDocuments({ landlord: id }) : 0,
    user.role === 'tenant' ? Tenancy.countDocuments({ tenant: id, status: 'active' }) : 0,
    AuditLog.find({ $or: [{ actor: id }, { entityType: 'User', entityId: id }] })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);
  return { user, counts: { properties, activeTenancies }, activity };
}

async function create({ name, email, password, role, phone }, actor, req) {
  if (await User.exists({ email })) throw ApiError.conflict('A user with this email already exists');
  // Accounts created by an admin must change the temporary password at first login
  const user = await User.create({ name, email, password, role, phone, mustChangePassword: true, emailVerified: true });
  await audit.record({ actor, action: 'user.created', entityType: 'User', entityId: user._id, changes: { role, email }, req });
  if (role === 'landlord') {
    await notifications.create({
      recipient: user._id,
      sender: actor.id,
      type: 'landlord_created',
      title: 'Welcome to RentConnect',
      message: 'Your landlord account was created. Please change your password after first login.',
      relatedEntity: user._id,
      relatedEntityType: 'User',
    });
  }
  return user.toSafeJSON();
}

async function update(id, patch, actor, req) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (patch.email && patch.email !== user.email && (await User.exists({ email: patch.email, _id: { $ne: id } }))) {
    throw ApiError.conflict('A user with this email already exists');
  }
  const before = {};
  for (const k of Object.keys(patch)) {
    before[k] = user[k];
    user[k] = patch[k];
  }
  await user.save();
  await audit.record({ actor, action: 'user.updated', entityType: 'User', entityId: user._id, changes: { before, after: patch }, req });
  return user.toSafeJSON();
}

async function setStatus(id, status, actor, req) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (String(user._id) === String(actor.id) && status !== 'active')
    throw ApiError.unprocessable('You cannot deactivate or suspend your own account');
  if (user.role === 'admin' && user.status === 'active' && status !== 'active' && (await otherActiveAdmins(user._id)) === 0) {
    throw ApiError.unprocessable('Cannot deactivate the last active administrator');
  }
  const from = user.status;
  user.status = status;
  await user.save();
  if (status !== 'active') {
    await revokeSessions(user._id);
    registry.disconnectUser(user._id);
  }
  const action =
    status === 'suspended'
      ? 'user.suspended'
      : status === 'active'
        ? from === 'suspended'
          ? 'user.restored'
          : 'user.activated'
        : 'user.deactivated';
  await audit.record({ actor, action, entityType: 'User', entityId: user._id, changes: { from, to: status }, req });
  return user.toSafeJSON();
}

async function setRole(id, role, actor, req) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === role) return user.toSafeJSON();
  if (String(user._id) === String(actor.id)) throw ApiError.unprocessable('You cannot change your own role');
  if (user.role === 'admin' && user.status === 'active' && (await otherActiveAdmins(user._id)) === 0) {
    throw ApiError.unprocessable('Cannot demote the last active administrator');
  }
  // Role changes must not orphan business records
  if (user.role === 'landlord' && (await Property.exists({ landlord: id }))) {
    throw ApiError.unprocessable('Landlord still owns properties; reassign or archive them first');
  }
  if (user.role === 'tenant' && (await Tenancy.exists({ tenant: id, status: 'active' }))) {
    throw ApiError.unprocessable('Tenant has an active tenancy; end it first');
  }
  const from = user.role;
  user.role = role;
  await user.save();
  await revokeSessions(user._id); // old tokens carry the old role
  await audit.record({ actor, action: 'user.role_changed', entityType: 'User', entityId: user._id, changes: { from, to: role }, req });
  return user.toSafeJSON();
}

// Self-service profile (non-privileged fields only)
async function updateProfile(userId, patch) {
  const user = await User.findById(userId);
  Object.assign(user, patch);
  await user.save();
  return user.toSafeJSON();
}

module.exports = { list, getById, create, update, setStatus, setRole, updateProfile };
