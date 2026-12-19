'use strict';
const mongoose = require('mongoose');
const User = require('../models/User');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const RentInvoice = require('../models/RentInvoice');
const Payment = require('../models/Payment');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Notification = require('../models/Notification');
const Thread = require('../models/Thread');
const OwnerRequest = require('../models/OwnerRequest');
const invoiceService = require('./invoiceService');

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const toMap = (rows, key = '_id', val = 'count') => Object.fromEntries(rows.map((r) => [r[key], r[val]]));
const currentMonth = () => invoiceService.monthOf(new Date());
const sumBy = async (Model, match, field = '$amount') => {
  const [r] = await Model.aggregate([{ $match: match }, { $group: { _id: null, total: { $sum: field }, count: { $sum: 1 } } }]);
  return { total: r ? r.total : 0, count: r ? r.count : 0 };
};

async function monthlySeries(match, months = 12) {
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - (months - 1), 1);
  since.setUTCHours(0, 0, 0, 0);
  const [invoiced, collected] = await Promise.all([
    RentInvoice.aggregate([
      { $match: { ...match, billingMonth: { $gte: invoiceService.monthOf(since) } } },
      { $group: { _id: '$billingMonth', invoices: { $sum: 1 }, invoicedAmount: { $sum: '$amount' } } },
    ]),
    Payment.aggregate([
      { $match: { ...match, status: 'verified', verifiedAt: { $gte: since } } },
      {
        $group: { _id: { $dateToString: { format: '%Y-%m', date: '$verifiedAt' } }, collected: { $sum: '$amount' }, payments: { $sum: 1 } },
      },
    ]),
  ]);
  const map = {};
  for (const r of invoiced)
    map[r._id] = { month: r._id, invoices: r.invoices, invoicedAmount: r.invoicedAmount, collected: 0, payments: 0 };
  for (const r of collected)
    map[r._id] = { month: r._id, invoices: 0, invoicedAmount: 0, ...(map[r._id] || {}), collected: r.collected, payments: r.payments };
  return Object.values(map).sort((a, b) => a.month.localeCompare(b.month));
}

async function admin() {
  await invoiceService.flagOverdue();
  const [pendingOwnerRequests, users, props, inv, collections, maint, series, regs] = await Promise.all([
    OwnerRequest.countDocuments({ status: 'pending' }),
    User.aggregate([{ $group: { _id: { role: '$role', status: '$status' }, count: { $sum: 1 } } }]),
    Property.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    RentInvoice.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
    sumBy(Payment, { status: 'verified' }),
    MaintenanceRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    monthlySeries({}),
    User.aggregate([
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]),
  ]);
  const byRole = {};
  const byStatus = {};
  for (const r of users) {
    byRole[r._id.role] = (byRole[r._id.role] || 0) + r.count;
    byStatus[r._id.status] = (byStatus[r._id.status] || 0) + r.count;
  }
  const p = toMap(props);
  const i = toMap(inv);
  const m = toMap(maint);
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  return {
    users: {
      total: sum(byRole),
      landlords: byRole.landlord || 0,
      tenants: byRole.tenant || 0,
      admins: byRole.admin || 0,
      active: byStatus.active || 0,
      suspended: byStatus.suspended || 0,
      inactive: byStatus.inactive || 0,
      pendingOwnerRequests,
    },
    properties: { total: sum(p), occupied: p.occupied || 0, vacant: p.available || 0, inactive: p.inactive || 0 },
    invoices: {
      total: sum(i),
      paid: i.paid || 0,
      unpaid: i.unpaid || 0,
      overdue: i.overdue || 0,
      delayed: i.delayed || 0,
      pendingVerification: i.pending_verification || 0,
      outstandingAmount: inv.filter((r) => r._id !== 'paid').reduce((a, r) => a + r.amount, 0),
    },
    collections: { totalCollected: collections.total, verifiedPayments: collections.count },
    maintenance: {
      total: sum(m),
      pending: m.pending || 0,
      completed: m.completed || 0,
      inProgress: m.in_progress || 0,
      cancelled: m.cancelled || 0,
    },
    monthly: { rent: series, registrations: regs.map((r) => ({ month: r._id, users: r.count })) },
  };
}

async function landlord(userId) {
  const L = oid(userId);
  const month = currentMonth();
  await invoiceService.flagOverdue({ landlord: L });
  const [props, tenantsAgg, inv, thisMonth, collectedMonth, delays, maint, recentInvoices, recentTenancies, recentPayments, series] =
    await Promise.all([
      Property.aggregate([{ $match: { landlord: L } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Tenancy.distinct('tenant', { landlord: L, status: 'active' }),
      RentInvoice.aggregate([{ $match: { landlord: L } }, { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
      sumBy(RentInvoice, { landlord: L, billingMonth: month }),
      sumBy(RentInvoice, { landlord: L, billingMonth: month, status: 'paid' }),
      RentInvoice.countDocuments({ landlord: L, delayRequested: true }),
      MaintenanceRequest.aggregate([{ $match: { landlord: L } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      RentInvoice.find({ landlord: L }).sort({ createdAt: -1 }).limit(5).populate('tenant', 'name').populate('property', 'title').lean(),
      Tenancy.find({ landlord: L }).sort({ updatedAt: -1 }).limit(5).populate('tenant', 'name').populate('property', 'title').lean(),
      Payment.find({ landlord: L }).sort({ createdAt: -1 }).limit(5).populate('tenant', 'name').lean(),
      monthlySeries({ landlord: L }, 6),
    ]);
  const p = toMap(props);
  const i = toMap(inv);
  const m = toMap(maint);
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const activity = [
    ...recentTenancies.map((t) => ({
      type: t.status === 'active' ? 'tenant_added' : 'tenant_removed',
      at: t.updatedAt,
      tenant: t.tenant?.name,
      property: t.property?.title,
    })),
    ...recentPayments.map((x) => ({ type: `payment_${x.status}`, at: x.createdAt, tenant: x.tenant?.name, amount: x.amount })),
  ]
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 8);
  return {
    properties: { total: sum(p), occupied: p.occupied || 0, vacant: p.available || 0, inactive: p.inactive || 0 },
    tenants: { total: tenantsAgg.length },
    rent: {
      month,
      expectedThisMonth: thisMonth.total,
      collectedThisMonth: collectedMonth.total,
      outstanding: inv.filter((r) => r._id !== 'paid').reduce((a, r) => a + r.amount, 0),
      overdueInvoices: i.overdue || 0,
      pendingVerification: i.pending_verification || 0,
      pendingDelayRequests: delays,
    },
    maintenance: {
      pending: m.pending || 0,
      open: (m.pending || 0) + (m.reviewed || 0) + (m.scheduled || 0) + (m.in_progress || 0),
      completed: m.completed || 0,
    },
    recentInvoices,
    recentActivity: activity,
    monthly: series,
    // legacy keys read by the existing frontend dashboard
    stats: { properties: sum(p), openRequests: (m.pending || 0) + (m.in_progress || 0), overdueInvoices: i.overdue || 0 },
    counts: { properties: sum(p), tenants: tenantsAgg.length },
  };
}

async function tenant(userId) {
  const T = oid(userId);
  await invoiceService.flagOverdue({ tenant: T });
  const [properties, inv, nextDue, recentPaid, openMaint, recentMaint, threads, notifs, unreadNotifs] = await Promise.all([
    Property.find({ tenants: T, status: { $ne: 'inactive' } })
      .populate('landlord', 'name email phone')
      .select('-tenants')
      .lean(),
    RentInvoice.aggregate([{ $match: { tenant: T } }, { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
    RentInvoice.findOne({ tenant: T, status: { $in: ['unpaid', 'overdue', 'delayed'] } })
      .sort({ dueDate: 1 })
      .populate('property', 'title')
      .lean(),
    Payment.find({ tenant: T }).sort({ createdAt: -1 }).limit(10).populate('invoice', 'invoiceNumber billingMonth').lean(),
    MaintenanceRequest.countDocuments({ tenant: T, status: { $nin: ['completed', 'cancelled'] } }),
    MaintenanceRequest.find({ tenant: T }).sort({ updatedAt: -1 }).limit(5).populate('property', 'title').lean(),
    Thread.find({ tenant: T }).select('unreadForTenant').lean(),
    Notification.find({ recipient: T }).sort({ createdAt: -1 }).limit(5).lean(),
    Notification.countDocuments({ recipient: T, isRead: false }),
  ]);
  const i = toMap(inv);
  const pendingStatuses = ['unpaid', 'overdue', 'delayed', 'pending_verification'];
  return {
    properties,
    rent: {
      currentRentAmount: properties.reduce((a, p) => a + (p.rentAmount || 0), 0),
      nextDueDate: nextDue ? nextDue.dueDate : null,
      nextInvoice: nextDue || null,
      pendingInvoices: pendingStatuses.reduce((a, s) => a + (i[s] || 0), 0),
      paidInvoices: i.paid || 0,
      overdueInvoices: i.overdue || 0,
      pendingVerification: i.pending_verification || 0,
      outstandingAmount: inv.filter((r) => pendingStatuses.includes(r._id)).reduce((a, r) => a + r.amount, 0),
    },
    paymentHistory: recentPaid,
    maintenance: { open: openMaint, recentUpdates: recentMaint },
    unreadMessages: threads.reduce((a, t) => a + (t.unreadForTenant || 0), 0),
    notifications: { unread: unreadNotifs, recent: notifs },
    // legacy keys
    stats: {
      pendingRequests: recentMaint.filter((r) => r.status === 'pending').length,
      inProgressRequests: recentMaint.filter((r) => r.status === 'in_progress').length,
      overdueInvoices: i.overdue || 0,
    },
    counts: { properties: properties.length },
    recentRequests: recentMaint,
  };
}

module.exports = { admin, landlord, tenant };
