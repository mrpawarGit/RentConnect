'use strict';
const mongoose = require('mongoose');
const ApiError = require('../utils/ApiError');
const RentInvoice = require('../models/RentInvoice');
const Payment = require('../models/Payment');
const Property = require('../models/Property');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const invoiceService = require('./invoiceService');
const exporter = require('./exportService');

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const money = (n) => Number(n || 0).toFixed(2);

/** Ownership scope for aggregation $match stages (ids must be ObjectIds there). */
function scope(user, query = {}) {
  if (user.role === 'admin') return query.landlord ? { landlord: oid(query.landlord) } : {};
  if (user.role === 'landlord') return { landlord: oid(user.id) };
  return { tenant: oid(user.id) };
}
const dateMatch = (field, q) =>
  q.from || q.to ? { [field]: { ...(q.from ? { $gte: new Date(q.from) } : {}), ...(q.to ? { $lte: new Date(q.to) } : {}) } } : {};

async function rent(user, q) {
  await invoiceService.flagOverdue(user.role === 'admin' ? {} : user.role === 'landlord' ? { landlord: user.id } : { tenant: user.id });
  const match = { ...scope(user, q), ...dateMatch('dueDate', q) };
  if (q.status) match.status = q.status;
  const rows = await RentInvoice.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$billingMonth',
        invoices: { $sum: 1 },
        invoiced: { $sum: '$amount' },
        collected: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] } },
        outstanding: { $sum: { $cond: [{ $ne: ['$status', 'paid'] }, '$amount', 0] } },
        overdue: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  const data = rows.map((r) => ({
    month: r._id,
    invoices: r.invoices,
    invoiced: r.invoiced,
    collected: r.collected,
    outstanding: r.outstanding,
    overdue: r.overdue,
  }));
  const total = data.reduce(
    (a, r) => ({ invoiced: a.invoiced + r.invoiced, collected: a.collected + r.collected, outstanding: a.outstanding + r.outstanding }),
    { invoiced: 0, collected: 0, outstanding: 0 }
  );
  return {
    title: 'Rent report',
    rows: data,
    summary: {
      'Total invoiced': money(total.invoiced),
      'Total collected': money(total.collected),
      'Total outstanding': money(total.outstanding),
    },
    columns: [
      { key: 'month', header: 'Month' },
      { key: 'invoices', header: 'Invoices' },
      { key: 'invoiced', header: 'Invoiced', format: money },
      { key: 'collected', header: 'Collected', format: money },
      { key: 'outstanding', header: 'Outstanding', format: money },
      { key: 'overdue', header: 'Overdue #' },
    ],
  };
}

async function overdue(user, q) {
  await invoiceService.flagOverdue(user.role === 'admin' ? {} : user.role === 'landlord' ? { landlord: user.id } : { tenant: user.id });
  const rows = await RentInvoice.find({ ...scope(user, q), status: 'overdue', ...dateMatch('dueDate', q) })
    .sort({ dueDate: 1 })
    .limit(5000)
    .populate('tenant', 'name email')
    .populate('property', 'title')
    .lean();
  const data = rows.map((r) => ({
    invoiceNumber: r.invoiceNumber,
    tenant: r.tenant?.name,
    property: r.property?.title,
    dueDate: r.dueDate,
    daysOverdue: Math.floor((Date.now() - new Date(r.dueDate)) / 86400000),
    amount: r.amount,
  }));
  return {
    title: 'Overdue invoices',
    rows: data,
    summary: { 'Overdue invoices': data.length, 'Total overdue': money(data.reduce((a, r) => a + r.amount, 0)) },
    columns: [
      { key: 'invoiceNumber', header: 'Invoice' },
      { key: 'tenant', header: 'Tenant' },
      { key: 'property', header: 'Property' },
      { key: 'dueDate', header: 'Due date' },
      { key: 'daysOverdue', header: 'Days overdue' },
      { key: 'amount', header: 'Amount', format: money },
    ],
  };
}

async function occupancy(user, q) {
  if (user.role === 'tenant') throw ApiError.forbidden('Access denied');
  const rows = await Property.aggregate([
    { $match: user.role === 'admin' ? (q.landlord ? { landlord: oid(q.landlord) } : {}) : { landlord: oid(user.id) } },
    { $project: { title: 1, address: 1, status: 1, rentAmount: 1, tenantCount: { $size: '$tenants' } } },
    { $sort: { title: 1 } },
    { $limit: 5000 },
  ]);
  const occupied = rows.filter((r) => r.status === 'occupied').length;
  return {
    title: 'Property occupancy',
    rows,
    summary: {
      Properties: rows.length,
      Occupied: occupied,
      Vacant: rows.filter((r) => r.status === 'available').length,
      'Occupancy rate': rows.length ? `${((occupied / rows.length) * 100).toFixed(1)}%` : '0%',
    },
    columns: [
      { key: 'title', header: 'Property' },
      { key: 'address', header: 'Address' },
      { key: 'status', header: 'Status' },
      { key: 'tenantCount', header: 'Tenants' },
      { key: 'rentAmount', header: 'Rent', format: money },
    ],
  };
}

async function maintenance(user, q) {
  const match = { ...scope(user, q), ...dateMatch('createdAt', q) };
  const rows = await MaintenanceRequest.aggregate([
    { $match: match },
    { $group: { _id: { status: '$status', urgency: '$urgency', category: '$category' }, count: { $sum: 1 } } },
    { $sort: { '_id.status': 1, '_id.urgency': 1 } },
  ]);
  const data = rows.map((r) => ({ status: r._id.status, urgency: r._id.urgency, category: r._id.category, count: r.count }));
  return {
    title: 'Maintenance statistics',
    rows: data,
    summary: { 'Total requests': data.reduce((a, r) => a + r.count, 0) },
    columns: [
      { key: 'status', header: 'Status' },
      { key: 'urgency', header: 'Urgency' },
      { key: 'category', header: 'Category' },
      { key: 'count', header: 'Count' },
    ],
  };
}

async function payments(user, q) {
  const match = { ...scope(user, q), ...dateMatch('createdAt', q) };
  if (q.status) match.status = q.status;
  const rows = await Payment.find(match)
    .sort({ createdAt: -1 })
    .limit(5000)
    .populate('invoice', 'invoiceNumber billingMonth')
    .populate('tenant', 'name')
    .lean();
  const data = rows.map((r) => ({
    date: r.createdAt,
    invoice: r.invoice?.invoiceNumber,
    month: r.invoice?.billingMonth,
    tenant: r.tenant?.name,
    amount: r.amount,
    method: r.method,
    status: r.status,
    verifiedAt: r.verifiedAt,
  }));
  return {
    title: 'Payment history',
    rows: data,
    summary: {
      Payments: data.length,
      'Verified total': money(data.filter((r) => r.status === 'verified').reduce((a, r) => a + r.amount, 0)),
    },
    columns: [
      { key: 'date', header: 'Date' },
      { key: 'invoice', header: 'Invoice' },
      { key: 'month', header: 'Month' },
      { key: 'tenant', header: 'Tenant' },
      { key: 'amount', header: 'Amount', format: money },
      { key: 'method', header: 'Method' },
      { key: 'status', header: 'Status' },
      { key: 'verifiedAt', header: 'Verified' },
    ],
  };
}

const builders = { rent, overdue, occupancy, maintenance, payments };

async function build(name, user, query) {
  return builders[name](user, query);
}

async function exportReport(name, user, query, format) {
  const r = await build(name, user, query);
  const buffer = await exporter.render(format, r.title, r.columns, r.rows, r.summary);
  return { buffer, mime: exporter.MIME[format], filename: `${name}-report.${format}` };
}

// Invoice / receipt PDF
async function invoiceDocument(user, id, type) {
  const inv = await invoiceService.getScoped(user, id);
  if (type === 'receipt') {
    const pay = await Payment.findOne({ invoice: inv._id, status: 'verified' }).sort({ verifiedAt: -1 });
    if (!pay) throw ApiError.notFound('No receipt: this invoice has no verified payment');
    return exporter.documentPdf('Payment Receipt', [
      ['Receipt', pay.receipt?.receiptNumber],
      ['Invoice', inv.invoiceNumber],
      ['Tenant', inv.tenant?.name],
      ['Property', inv.property?.title],
      ['Billing month', inv.billingMonth],
      ['Amount paid', `${pay.amount.toFixed(2)} ${inv.currency}`],
      ['Method', pay.method],
      ['Verified at', pay.verifiedAt?.toISOString()],
    ]);
  }
  return exporter.documentPdf('Rent Invoice', [
    ['Invoice', inv.invoiceNumber],
    ['Status', inv.status],
    ['Landlord', inv.landlord?.name],
    ['Tenant', inv.tenant?.name],
    ['Property', inv.property?.title],
    ['Billing month', inv.billingMonth],
    ['Amount', `${inv.amount.toFixed(2)} ${inv.currency}`],
    ['Due date', new Date(inv.dueDate).toISOString().slice(0, 10)],
  ]);
}

module.exports = { build, exportReport, invoiceDocument, builders };
