'use strict';
const ApiError = require('../utils/ApiError');
const { paginate } = require('../utils/pagination');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const audit = require('./auditService');
const notifications = require('./notificationService');

const TERMINAL = ['completed', 'cancelled'];
const TIMELINE_ACTION = {
  reviewed: 'reviewed',
  scheduled: 'scheduled',
  in_progress: 'in_progress',
  completed: 'completed',
  cancelled: 'cancelled',
  pending: 'reviewed',
};

function scopeFilter(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'landlord') return { landlord: user.id };
  return { tenant: user.id };
}

async function create(user, data, attachmentUrls, req) {
  const property = await Property.findOne({ _id: data.propertyId, tenants: user.id, status: { $ne: 'inactive' } });
  // active-tenancy check: both the denormalised list and the tenancy record must agree
  if (!property || !(await Tenancy.exists({ property: property._id, tenant: user.id, status: 'active' }))) {
    throw ApiError.forbidden('You are not an active tenant of this property');
  }
  const doc = await MaintenanceRequest.create({
    tenant: user.id,
    property: property._id,
    landlord: property.landlord,
    category: data.category,
    urgency: data.urgency,
    description: data.description,
    attachments: attachmentUrls,
    timeline: [{ action: 'created', note: 'Request submitted', by: user.id, toStatus: 'pending' }],
  });
  await audit.record({ actor: user, action: 'maintenance.created', entityType: 'MaintenanceRequest', entityId: doc._id, req });
  await notifications.create({
    recipient: property.landlord,
    sender: user.id,
    type: 'maintenance_created',
    title: `New ${doc.urgency} maintenance request`,
    message: `${user.name}: ${doc.category} issue at "${property.title}"`,
    relatedEntity: doc._id,
    relatedEntityType: 'MaintenanceRequest',
  });
  return doc.toObject();
}

async function list(user, query) {
  const filter = { ...scopeFilter(user) };
  for (const k of ['status', 'urgency', 'category', 'property']) if (query[k]) filter[k] = query[k];
  if (query.tenant && user.role !== 'tenant') filter.tenant = query.tenant;
  if (query.open) filter.status = { $nin: TERMINAL };
  return paginate(
    MaintenanceRequest,
    filter,
    query,
    { sortable: ['createdAt', 'updatedAt', 'urgency', 'status'], defaultSort: '-createdAt' },
    (q) => q.populate('property', 'title address').populate('tenant', 'name email')
  );
}

async function getScoped(user, id) {
  const doc = await MaintenanceRequest.findOne({ _id: id, ...scopeFilter(user) });
  if (!doc) throw ApiError.notFound('Maintenance request not found');
  return doc;
}

async function getById(user, id) {
  const doc = await MaintenanceRequest.findOne({ _id: id, ...scopeFilter(user) })
    .populate('property', 'title address')
    .populate('tenant', 'name email phone')
    .populate('timeline.by', 'name role')
    .lean();
  if (!doc) throw ApiError.notFound('Maintenance request not found');
  return doc;
}

async function updateStatus(user, id, { status, note, resolutionNotes }, req) {
  const doc = await getScoped(user, id);
  if (user.role === 'tenant') {
    // tenants may only withdraw their own request while it has not been picked up
    if (status !== 'cancelled' || doc.status !== 'pending') throw ApiError.forbidden('Tenants can only cancel a pending request');
  } else if (user.role === 'admin') {
    throw ApiError.forbidden('Administrators have read-only access to maintenance requests');
  }
  if (TERMINAL.includes(doc.status)) throw ApiError.conflict(`Request is already ${doc.status}`);
  if (doc.status === status) throw ApiError.conflict(`Request is already ${status}`);

  const from = doc.status;
  doc.status = status;
  doc.timeline.push({ action: TIMELINE_ACTION[status], note, by: user.id, fromStatus: from, toStatus: status });
  if (status === 'completed') {
    doc.completedAt = new Date();
    if (resolutionNotes) doc.resolutionNotes = resolutionNotes;
  }
  await doc.save();
  await audit.record({
    actor: user,
    action: 'maintenance.status_changed',
    entityType: 'MaintenanceRequest',
    entityId: doc._id,
    changes: { from, to: status },
    req,
  });

  const other = user.role === 'tenant' ? doc.landlord : doc.tenant;
  await notifications.create({
    recipient: other,
    sender: user.id,
    type: status === 'completed' ? 'maintenance_completed' : 'maintenance_updated',
    title: status === 'completed' ? 'Maintenance completed' : 'Maintenance request updated',
    message: `Request status changed from ${from} to ${status}`,
    relatedEntity: doc._id,
    relatedEntityType: 'MaintenanceRequest',
  });
  return doc.toObject();
}

async function addComment(user, id, { note }, req) {
  if (user.role === 'admin') throw ApiError.forbidden('Administrators cannot comment on maintenance requests');
  const doc = await getScoped(user, id);
  doc.timeline.push({ action: 'comment', note, by: user.id });
  await doc.save();
  await audit.record({ actor: user, action: 'maintenance.commented', entityType: 'MaintenanceRequest', entityId: doc._id, req });
  await notifications.create({
    recipient: user.role === 'tenant' ? doc.landlord : doc.tenant,
    sender: user.id,
    type: 'maintenance_updated',
    title: 'New comment on maintenance request',
    message: note.slice(0, 120),
    relatedEntity: doc._id,
    relatedEntityType: 'MaintenanceRequest',
  });
  return doc.toObject();
}

async function assign(user, id, { name, contact, scheduledFor }, req) {
  const doc = await getScoped(user, id); // landlord scope: only own properties
  if (TERMINAL.includes(doc.status)) throw ApiError.conflict(`Request is already ${doc.status}`);
  doc.assignedTo = { name, contact, scheduledFor };
  doc.timeline.push({ action: 'assigned', note: `Assigned to ${name}`, by: user.id });
  if (scheduledFor && ['pending', 'reviewed'].includes(doc.status)) {
    doc.timeline.push({ action: 'scheduled', by: user.id, fromStatus: doc.status, toStatus: 'scheduled' });
    doc.status = 'scheduled';
  }
  await doc.save();
  await audit.record({
    actor: user,
    action: 'maintenance.assigned',
    entityType: 'MaintenanceRequest',
    entityId: doc._id,
    changes: { name },
    req,
  });
  await notifications.create({
    recipient: doc.tenant,
    sender: user.id,
    type: 'maintenance_updated',
    title: 'Maintenance assigned',
    message: `${name} has been assigned to your request`,
    relatedEntity: doc._id,
    relatedEntityType: 'MaintenanceRequest',
  });
  return doc.toObject();
}

module.exports = { create, list, getById, updateStatus, addComment, assign, scopeFilter, TERMINAL };
