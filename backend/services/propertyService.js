'use strict';
const ApiError = require('../utils/ApiError');
const { paginate, escapeRegex } = require('../utils/pagination');
const { withTransaction } = require('../utils/transaction');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const User = require('../models/User');
const RentInvoice = require('../models/RentInvoice');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const audit = require('./auditService');
const notifications = require('./notificationService');

const OUTSTANDING = ['unpaid', 'overdue', 'delayed', 'pending_verification'];

/** Resource scope: what a given user may see at all. Single source of truth for property access. */
function scopeFilter(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'landlord') return { landlord: user.id };
  return { tenants: user.id };
}

function shape(user, p) {
  // Tenants must not see other tenants' details
  if (user.role === 'tenant' && p.tenants) return { ...p, tenants: undefined };
  return p;
}

const populateFor = (user) => (q) => {
  q.populate('landlord', 'name email phone');
  if (user.role !== 'tenant') q.populate('tenants', 'name email phone');
  return q;
};

async function list(user, query) {
  const filter = { ...scopeFilter(user) };
  if (query.status) filter.status = query.status;
  if (query.propertyType) filter.propertyType = query.propertyType;
  if (query.landlord && user.role === 'admin') filter.landlord = query.landlord;
  if (query.minRent !== undefined || query.maxRent !== undefined) {
    filter.rentAmount = {};
    if (query.minRent !== undefined) filter.rentAmount.$gte = query.minRent;
    if (query.maxRent !== undefined) filter.rentAmount.$lte = query.maxRent;
  }
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ title: rx }, { address: rx }];
  }
  const { items, meta } = await paginate(
    Property,
    filter,
    query,
    { sortable: ['createdAt', 'rentAmount', 'title'], defaultSort: '-createdAt' },
    populateFor(user)
  );
  return { items: items.map((p) => shape(user, p)), meta };
}

async function getById(user, id) {
  const p = await populateFor(user)(Property.findOne({ _id: id, ...scopeFilter(user) })).lean();
  if (!p) throw ApiError.notFound('Property not found'); // 404 (not 403) so ids of other landlords' properties are not confirmed
  const out = shape(user, p);
  if (user.role !== 'tenant') {
    out.tenancyHistory = await Tenancy.find({ property: id }).sort({ startDate: -1 }).populate('tenant', 'name email').limit(100).lean();
  }
  return out;
}

async function requireOwned(user, id) {
  const p = await Property.findOne({ _id: id, landlord: user.id });
  if (!p) throw ApiError.notFound('Property not found or not yours');
  return p;
}

async function create(user, data, req) {
  const { tenants = [], ...rest } = data;
  const property = await Property.create({ ...rest, landlord: user.id });
  for (const tenantId of tenants) await addTenant(user, property._id, { tenantId }, req, { byId: true });
  await audit.record({ actor: user, action: 'property.created', entityType: 'Property', entityId: property._id, req });
  return getById(user, property._id);
}

async function update(user, id, patch, req) {
  const property = await requireOwned(user, id);
  if (property.status === 'inactive') throw ApiError.unprocessable('Property is inactive; reactivate it first');
  Object.assign(property, patch);
  if (patch.rentSettings) property.rentSettings = { ...property.rentSettings.toObject(), ...patch.rentSettings };
  await property.save();
  await audit.record({
    actor: user,
    action: 'property.updated',
    entityType: 'Property',
    entityId: property._id,
    changes: Object.keys(patch),
    req,
  });
  return getById(user, id);
}

/**
 * DELETE semantics (history is never lost):
 *  - active tenants or outstanding invoices -> 409
 *  - has historical records -> archived (status "inactive")
 *  - brand-new, no records -> hard delete
 */
async function remove(user, id, req) {
  const property = await requireOwned(user, id);
  if (property.tenants.length || (await Tenancy.exists({ property: id, status: 'active' }))) {
    throw ApiError.conflict('Property has active tenants. Remove them first.');
  }
  if (await RentInvoice.exists({ property: id, status: { $in: OUTSTANDING } })) {
    throw ApiError.conflict('Property has outstanding invoices. Resolve them before removing the property.');
  }
  const hasHistory =
    (await Tenancy.exists({ property: id })) ||
    (await RentInvoice.exists({ property: id })) ||
    (await MaintenanceRequest.exists({ property: id }));
  if (hasHistory) {
    property.status = 'inactive';
    property.deactivatedAt = new Date();
    property.deactivatedBy = user.id;
    await property.save();
    await audit.record({ actor: user, action: 'property.archived', entityType: 'Property', entityId: property._id, req });
    return { deleted: false, archived: true };
  }
  await property.deleteOne();
  await audit.record({ actor: user, action: 'property.deleted', entityType: 'Property', entityId: property._id, req });
  return { deleted: true, archived: false };
}

async function reactivate(user, id, req) {
  const property = await requireOwned(user, id);
  property.status = property.tenants.length ? 'occupied' : 'available';
  property.deactivatedAt = null;
  await property.save();
  await audit.record({ actor: user, action: 'property.reactivated', entityType: 'Property', entityId: property._id, req });
  return getById(user, id);
}

async function adminSetStatus(admin, id, status, req) {
  const property = await Property.findById(id);
  if (!property) throw ApiError.notFound('Property not found');
  const from = property.status;
  property.status = status === 'active' ? (property.tenants.length ? 'occupied' : 'available') : 'inactive';
  property.deactivatedAt = property.status === 'inactive' ? new Date() : null;
  await property.save();
  await audit.record({
    actor: admin,
    action: property.status === 'inactive' ? 'property.deactivated' : 'property.activated',
    entityType: 'Property',
    entityId: property._id,
    changes: { from, to: property.status },
    req,
  });
  return property.toObject();
}

async function addTenant(user, propertyId, { email, tenantId }, req, opts = {}) {
  const property = await requireOwned(user, propertyId);
  if (property.status === 'inactive') throw ApiError.unprocessable('Cannot add tenants to an inactive property');
  const tenant = opts.byId || tenantId ? await User.findById(tenantId) : await User.findOne({ email });
  if (!tenant) throw ApiError.notFound('No tenant user with this email');
  // Landlords/admins can never become tenants
  if (tenant.role !== 'tenant') throw ApiError.unprocessable('Only tenant accounts can be assigned to a property');
  if (tenant.status !== 'active') throw ApiError.unprocessable('Tenant account is not active');
  if (await Tenancy.exists({ property: property._id, tenant: tenant._id, status: 'active' })) {
    throw ApiError.conflict('Tenant is already assigned to this property');
  }
  await withTransaction(async (session) => {
    const opt = session ? { session } : undefined;
    await Tenancy.create([{ property: property._id, tenant: tenant._id, landlord: user.id }], opt);
    await Property.updateOne({ _id: property._id }, { $addToSet: { tenants: tenant._id }, $set: { status: 'occupied' } }, opt);
  });
  await audit.record({
    actor: user,
    action: 'tenancy.created',
    entityType: 'Property',
    entityId: property._id,
    changes: { tenant: String(tenant._id) },
    req,
  });
  await notifications.create({
    recipient: tenant._id,
    sender: user.id,
    type: 'property_assigned',
    title: 'You were added to a property',
    message: `You have been assigned to "${property.title}"`,
    relatedEntity: property._id,
    relatedEntityType: 'Property',
  });
  await notifications.create({
    recipient: user.id,
    type: 'tenant_added',
    title: 'Tenant added',
    message: `${tenant.name} was added to "${property.title}"`,
    relatedEntity: property._id,
    relatedEntityType: 'Property',
  });
  return getById(user, property._id);
}

async function removeTenant(user, propertyId, tenantId, req) {
  const property = await requireOwned(user, propertyId);
  const tenancy = await Tenancy.findOne({ property: propertyId, tenant: tenantId, status: 'active' });
  if (!tenancy) throw ApiError.notFound('Tenant is not assigned to this property');
  await withTransaction(async (session) => {
    const opt = session ? { session } : undefined;
    await Tenancy.updateOne({ _id: tenancy._id }, { $set: { status: 'ended', endDate: new Date(), endedBy: user.id } }, opt);
    await Property.updateOne({ _id: property._id }, { $pull: { tenants: tenancy.tenant } }, opt);
    const fresh = await Property.findById(property._id).session(session || null);
    if (!fresh.tenants.length && fresh.status === 'occupied') {
      await Property.updateOne({ _id: property._id }, { $set: { status: 'available' } }, opt);
    }
  });
  // Invoices, payments and maintenance history are intentionally left untouched.
  await audit.record({
    actor: user,
    action: 'tenancy.ended',
    entityType: 'Property',
    entityId: property._id,
    changes: { tenant: String(tenantId) },
    req,
  });
  return getById(user, propertyId);
}

async function addImages(user, id, urls) {
  const property = await requireOwned(user, id);
  if (property.images.length + urls.length > 10) throw ApiError.unprocessable('A property can have at most 10 images');
  property.images.push(...urls);
  await property.save();
  return property.toObject();
}

// ---- Tenant-side & landlord tenant directory ----

async function myTenancies(tenantId) {
  return Property.find({ tenants: tenantId, status: { $ne: 'inactive' } })
    .populate('landlord', 'name email phone')
    .select('-tenants')
    .lean();
}

async function landlordTenants(user, query) {
  const filter = user.role === 'admin' ? { status: 'active' } : { landlord: user.id, status: 'active' };
  const { items, meta } = await paginate(Tenancy, filter, query, { sortable: ['startDate', 'createdAt'], defaultSort: '-startDate' }, (q) =>
    q.populate('tenant', 'name email phone').populate('property', 'title address')
  );
  return { items, meta };
}

async function tenantDetail(user, tenantId) {
  const scope = user.role === 'admin' ? {} : { landlord: user.id };
  const tenancies = await Tenancy.find({ tenant: tenantId, ...scope })
    .populate('property', 'title address')
    .sort({ startDate: -1 })
    .lean();
  if (!tenancies.length) throw ApiError.notFound('Tenant not found');
  const tenant = await User.findById(tenantId).select('name email phone createdAt').lean();
  const Payment = require('../models/Payment');
  const payments = await Payment.find({ tenant: tenantId, ...scope })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return { tenant, tenancies, payments };
}

module.exports = {
  scopeFilter,
  list,
  getById,
  create,
  update,
  remove,
  reactivate,
  adminSetStatus,
  addTenant,
  removeTenant,
  addImages,
  myTenancies,
  landlordTenants,
  tenantDetail,
  OUTSTANDING,
};
