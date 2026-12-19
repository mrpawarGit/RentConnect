'use strict';
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const { paginate } = require('../utils/pagination');
const OwnerRequest = require('../models/OwnerRequest');
const User = require('../models/User');
const audit = require('./auditService');
const notifications = require('./notificationService');

const GENERIC = 'Thanks! Your request was received. An administrator will review it and contact you.';

/** Always answers the same way, so the form cannot be used to discover which emails are registered. */
async function submit(data) {
  const exists = await User.exists({ email: data.email });
  if (!exists) {
    try {
      const doc = await OwnerRequest.create(data);
      const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').limit(20).lean();
      await notifications.createMany(
        admins.map((a) => ({
          recipient: a._id,
          type: 'user_registered',
          title: 'New owner access request',
          message: `${doc.name} (${doc.email}) asked for a property owner account`,
        }))
      );
    } catch (err) {
      if (err.code !== 11000) throw err; // already pending: idempotent
    }
  }
  return { message: GENERIC };
}

const list = (query) =>
  paginate(OwnerRequest, query.status ? { status: query.status } : {}, query, {
    sortable: ['createdAt', 'name'],
    defaultSort: '-createdAt',
  });

// 12 chars, always contains upper, lower, digit: satisfies the password policy
function temporaryPassword() {
  const pick = (set) => set[crypto.randomInt(set.length)];
  const U = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const L = 'abcdefghijkmnpqrstuvwxyz';
  const D = '23456789';
  const chars = [pick(U), pick(L), pick(D), ...Array.from({ length: 9 }, () => pick(U + L + D))];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

async function approve(admin, id, req) {
  // atomic claim: two admins approving at once cannot create two accounts
  const request = await OwnerRequest.findOneAndUpdate(
    { _id: id, status: 'pending' },
    { $set: { status: 'approved', reviewedBy: admin.id, reviewedAt: new Date() } },
    { new: true }
  );
  if (!request) throw ApiError.conflict('This request was already processed or does not exist');
  if (await User.exists({ email: request.email })) {
    await OwnerRequest.updateOne({ _id: id }, { $set: { status: 'rejected', rejectionReason: 'Email is already registered' } });
    throw ApiError.conflict('That email is already registered; the request was closed');
  }
  const password = temporaryPassword();
  let user;
  try {
    user = await User.create({
      name: request.name,
      email: request.email,
      phone: request.phone,
      password,
      role: 'landlord',
      mustChangePassword: true,
      emailVerified: true,
    });
  } catch (err) {
    await OwnerRequest.updateOne({ _id: id }, { $set: { status: 'pending' }, $unset: { reviewedBy: 1, reviewedAt: 1 } });
    throw err;
  }
  await OwnerRequest.updateOne({ _id: id }, { $set: { user: user._id } });
  await audit.record({
    actor: admin,
    action: 'owner_request.approved',
    entityType: 'User',
    entityId: user._id,
    changes: { email: user.email },
    req,
  });
  await notifications.create({
    recipient: user._id,
    sender: admin.id,
    type: 'landlord_created',
    title: 'Welcome to RentConnect',
    message: 'Your owner account is ready. Please set a new password after your first login.',
    relatedEntity: user._id,
    relatedEntityType: 'User',
  });
  // the temporary password is returned ONCE to the approving admin to hand over (no email provider); it is never stored in clear text or logged
  return { user: user.toSafeJSON(), temporaryPassword: password };
}

async function reject(admin, id, { reason }, req) {
  const request = await OwnerRequest.findOneAndUpdate(
    { _id: id, status: 'pending' },
    { $set: { status: 'rejected', reviewedBy: admin.id, reviewedAt: new Date(), rejectionReason: reason } },
    { new: true }
  );
  if (!request) throw ApiError.conflict('This request was already processed or does not exist');
  await audit.record({
    actor: admin,
    action: 'owner_request.rejected',
    entityType: 'User',
    changes: { email: request.email, reason },
    req,
  });
  return request.toObject();
}

module.exports = { submit, list, approve, reject, GENERIC, temporaryPassword };
