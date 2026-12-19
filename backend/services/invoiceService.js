'use strict';
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const { paginate } = require('../utils/pagination');
const { withTransaction } = require('../utils/transaction');
const RentInvoice = require('../models/RentInvoice');
const Payment = require('../models/Payment');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const audit = require('./auditService');
const notifications = require('./notificationService');

const OPEN = ['unpaid', 'overdue', 'delayed'];

function scopeFilter(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'landlord') return { landlord: user.id };
  return { tenant: user.id };
}

const monthOf = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const monthBounds = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)) };
};
const invoiceNumber = (ym) => `INV-${ym.replace('-', '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
const baseStatus = (inv, now = new Date()) => (new Date(inv.dueDate) < now ? 'overdue' : 'unpaid');

/** Lazily flags overdue invoices inside a scope so results are right even between job runs. */
async function flagOverdue(scope = {}) {
  await RentInvoice.updateMany({ ...scope, status: 'unpaid', dueDate: { $lt: new Date() } }, { $set: { status: 'overdue' } });
}

async function create(user, data, req, { generatedBy = 'manual' } = {}) {
  const property = await Property.findOne({ _id: data.propertyId, ...(user.role === 'landlord' ? { landlord: user.id } : {}) });
  if (!property) throw ApiError.notFound('Property not found or not yours');
  if (property.status === 'inactive') throw ApiError.unprocessable('Property is inactive');
  if (!(await Tenancy.exists({ property: property._id, tenant: data.tenantId, status: 'active' }))) {
    throw ApiError.unprocessable('Tenant is not actively assigned to this property');
  }
  // billingMonth is canonical; legacy clients send periodStart/periodEnd instead
  const billingMonth = data.billingMonth || monthOf(new Date(data.periodStart));
  const bounds = monthBounds(billingMonth);
  const periodStart = data.periodStart || bounds.start;
  const periodEnd = data.periodEnd || bounds.end;
  if (new Date(periodEnd) < new Date(periodStart)) throw ApiError.badRequest('periodEnd must not be before periodStart');

  let inv;
  for (let i = 0; i < 3; i += 1) {
    try {
      inv = await RentInvoice.create({
        invoiceNumber: invoiceNumber(billingMonth),
        tenant: data.tenantId,
        landlord: property.landlord,
        property: property._id,
        billingMonth,
        amount: data.amount ?? property.rentAmount,
        currency: data.currency || 'USD',
        periodStart,
        periodEnd,
        dueDate: data.dueDate,
        notes: data.notes,
        generatedBy,
      });
      break;
    } catch (err) {
      if (err.code === 11000 && err.keyPattern && err.keyPattern.invoiceNumber) continue; // number clash, retry
      if (err.code === 11000) throw ApiError.conflict('An invoice for this tenant, property and billing month already exists');
      throw err;
    }
  }
  if (!inv) throw ApiError.conflict('Could not allocate an invoice number, please retry');
  await audit.record({
    actor: user,
    action: 'invoice.created',
    entityType: 'RentInvoice',
    entityId: inv._id,
    changes: { billingMonth, amount: inv.amount },
    req,
  });
  await notifications.create({
    recipient: inv.tenant,
    sender: inv.landlord,
    type: 'rent_invoice_created',
    title: 'New rent invoice',
    message: `Invoice ${inv.invoiceNumber} for ${billingMonth} is due ${new Date(inv.dueDate).toISOString().slice(0, 10)}`,
    relatedEntity: inv._id,
    relatedEntityType: 'RentInvoice',
  });
  return inv.toJSON();
}

async function list(user, query) {
  const scope = scopeFilter(user);
  await flagOverdue(scope);
  const filter = { ...scope };
  if (query.status) filter.status = query.status;
  if (query.property) filter.property = query.property;
  if (query.tenant && user.role !== 'tenant') filter.tenant = query.tenant;
  if (query.landlord && user.role === 'admin') filter.landlord = query.landlord;
  if (query.billingMonth) filter.billingMonth = query.billingMonth;
  if (query.from || query.to) {
    filter.dueDate = {};
    if (query.from) filter.dueDate.$gte = query.from;
    if (query.to) filter.dueDate.$lte = query.to;
  }
  return paginate(RentInvoice, filter, query, { sortable: ['dueDate', 'createdAt', 'amount'], defaultSort: '-dueDate' }, (q) =>
    q.populate('tenant', 'name email').populate('property', 'title address')
  );
}

async function getScoped(user, id, { populate = true } = {}) {
  let q = RentInvoice.findOne({ _id: id, ...scopeFilter(user) });
  if (populate) q = q.populate('tenant', 'name email phone').populate('property', 'title address').populate('landlord', 'name email phone');
  const inv = await q;
  if (!inv) throw ApiError.notFound('Invoice not found');
  return inv;
}

async function getById(user, id) {
  await flagOverdue({ _id: id });
  const inv = await getScoped(user, id);
  const payments = await Payment.find({ invoice: id }).sort({ createdAt: -1 }).lean();
  return { ...inv.toJSON(), payments };
}

async function update(user, id, patch, req) {
  const inv = await getScoped(user, id, { populate: false });
  if (['paid', 'pending_verification'].includes(inv.status) && user.role !== 'admin') {
    throw ApiError.conflict(`Invoice is ${inv.status}; it can no longer be edited`);
  }
  const { reason, ...fields } = patch;
  if (user.role === 'admin') {
    if (!reason) throw ApiError.badRequest('A reason is required for administrative corrections');
  } else if (fields.status) {
    throw ApiError.forbidden('Only an administrator can change an invoice status directly');
  }
  const before = {};
  for (const k of Object.keys(fields)) {
    before[k] = inv[k];
    inv[k] = fields[k];
  }
  if (fields.status === 'paid') inv.paidAt = inv.paidAt || new Date();
  if (fields.status && fields.status !== 'paid') inv.paidAt = null;
  await inv.save();
  await audit.record({
    actor: user,
    action: user.role === 'admin' ? 'invoice.corrected' : 'invoice.updated',
    entityType: 'RentInvoice',
    entityId: inv._id,
    changes: { before, after: fields, reason },
    req,
  });
  return inv.toJSON();
}

// ---------------- payment claims ----------------

async function submitClaim(user, id, { method, transactionReference, note }, proofUrl, req) {
  const inv = await getScoped(user, id, { populate: false });
  if (inv.status === 'paid') throw ApiError.conflict('Invoice is already paid');
  if (inv.status === 'pending_verification') throw ApiError.conflict('A payment claim is already awaiting verification');
  if (!transactionReference && !proofUrl) throw ApiError.badRequest('Provide a transaction reference or a payment proof');

  let payment;
  await withTransaction(async (session) => {
    const opt = session ? { session } : undefined;
    // Atomic state change: only succeeds if nobody else moved the invoice in the meantime
    const moved = await RentInvoice.findOneAndUpdate(
      { _id: inv._id, status: { $in: OPEN } },
      { $set: { status: 'pending_verification' } },
      { new: true, ...(session ? { session } : {}) }
    );
    if (!moved) throw ApiError.conflict('Invoice can no longer accept a payment claim');
    [payment] = await Payment.create(
      [
        {
          invoice: inv._id,
          tenant: inv.tenant,
          landlord: inv.landlord,
          amount: inv.amount, // amount is always taken from the invoice, never from the client
          method,
          transactionReference,
          note,
          proofAttachment: proofUrl,
          status: 'pending',
        },
      ],
      opt
    );
  });
  await audit.record({
    actor: user,
    action: 'payment.claim_submitted',
    entityType: 'Payment',
    entityId: payment._id,
    changes: { invoice: String(inv._id), method },
    req,
  });
  await notifications.create({
    recipient: inv.landlord,
    sender: user.id,
    type: 'payment_submitted',
    title: 'Payment claim submitted',
    message: `${user.name} submitted a payment claim for invoice ${inv.invoiceNumber}`,
    relatedEntity: inv._id,
    relatedEntityType: 'RentInvoice',
  });
  return payment.toObject();
}

async function pendingPayment(inv) {
  const p = await Payment.findOne({ invoice: inv._id, status: 'pending' });
  if (!p) throw ApiError.conflict('There is no pending payment claim for this invoice');
  return p;
}

async function verifyPayment(user, id, { note } = {}, req) {
  const inv = await getScoped(user, id, { populate: false }); // landlord must own it; admin any
  const pending = await pendingPayment(inv);
  let result;
  await withTransaction(async (session) => {
    const sopt = session ? { session } : {};
    // claim the payment atomically; a second concurrent verify gets null and fails
    const pay = await Payment.findOneAndUpdate(
      { _id: pending._id, status: 'pending' },
      {
        $set: {
          status: 'verified',
          verifiedBy: user.id,
          verifiedAt: new Date(),
          paidAt: new Date(),
          note: note || pending.note,
          receipt: { receiptNumber: `RCT-${inv.invoiceNumber || inv._id}`, issuedAt: new Date() },
        },
      },
      { new: true, ...sopt }
    );
    if (!pay) throw ApiError.conflict('Payment claim was already processed');
    const invoice = await RentInvoice.findOneAndUpdate(
      { _id: inv._id, status: 'pending_verification' },
      { $set: { status: 'paid', paidAt: new Date(), delayRequested: false } },
      { new: true, ...sopt }
    );
    if (!invoice) throw ApiError.conflict('Invoice is not awaiting verification');
    result = { invoice: invoice.toJSON(), payment: pay.toObject() };
  });
  await audit.record({
    actor: user,
    action: 'payment.verified',
    entityType: 'Payment',
    entityId: result.payment._id,
    changes: { invoice: String(inv._id), amount: result.payment.amount },
    req,
  });
  await notifications.create({
    recipient: inv.tenant,
    sender: user.id,
    type: 'payment_verified',
    title: 'Payment verified',
    message: `Your payment for invoice ${inv.invoiceNumber} was verified. Receipt ${result.payment.receipt.receiptNumber}.`,
    relatedEntity: inv._id,
    relatedEntityType: 'RentInvoice',
  });
  return result;
}

async function rejectPayment(user, id, { reason }, req) {
  const inv = await getScoped(user, id, { populate: false });
  const pending = await pendingPayment(inv);
  let result;
  await withTransaction(async (session) => {
    const sopt = session ? { session } : {};
    const pay = await Payment.findOneAndUpdate(
      { _id: pending._id, status: 'pending' },
      { $set: { status: 'rejected', rejectionReason: reason, verifiedBy: user.id, verifiedAt: new Date() } },
      { new: true, ...sopt }
    );
    if (!pay) throw ApiError.conflict('Payment claim was already processed');
    const invoice = await RentInvoice.findOneAndUpdate(
      { _id: inv._id, status: 'pending_verification' },
      { $set: { status: baseStatus(inv) } },
      { new: true, ...sopt }
    );
    result = { invoice: invoice.toJSON(), payment: pay.toObject() };
  });
  await audit.record({
    actor: user,
    action: 'payment.rejected',
    entityType: 'Payment',
    entityId: result.payment._id,
    changes: { invoice: String(inv._id), reason },
    req,
  });
  await notifications.create({
    recipient: inv.tenant,
    sender: user.id,
    type: 'payment_rejected',
    title: 'Payment claim rejected',
    message: `Your payment claim for invoice ${inv.invoiceNumber} was rejected: ${reason}`,
    relatedEntity: inv._id,
    relatedEntityType: 'RentInvoice',
  });
  return result;
}

// ---------------- delay requests ----------------

async function requestDelay(user, id, { reason, requestedDueDate }, req) {
  const inv = await getScoped(user, id, { populate: false });
  if (['paid', 'pending_verification'].includes(inv.status)) throw ApiError.conflict(`Cannot request a delay for a ${inv.status} invoice`);
  if (inv.delayRequested) throw ApiError.conflict('A delay request is already pending');
  if (requestedDueDate && new Date(requestedDueDate) <= new Date(inv.dueDate)) {
    throw ApiError.badRequest('requestedDueDate must be later than the current due date');
  }
  inv.delayRequested = true;
  inv.delayReason = reason;
  inv.requestedDueDate = requestedDueDate;
  inv.delayDecision = null;
  inv.statusBeforeDelay = inv.status;
  inv.status = 'delayed';
  await inv.save();
  await audit.record({ actor: user, action: 'invoice.delay_requested', entityType: 'RentInvoice', entityId: inv._id, req });
  await notifications.create({
    recipient: inv.landlord,
    sender: user.id,
    type: 'rent_delay_requested',
    title: 'Rent delay requested',
    message: `${user.name} requested a delay for invoice ${inv.invoiceNumber}`,
    relatedEntity: inv._id,
    relatedEntityType: 'RentInvoice',
  });
  return inv.toJSON();
}

async function decideDelay(user, id, approve, { approvedDueDate, note } = {}, req) {
  const inv = await getScoped(user, id, { populate: false });
  if (!inv.delayRequested) throw ApiError.conflict('There is no pending delay request on this invoice');
  if (approve) {
    const newDue = approvedDueDate || inv.requestedDueDate;
    if (!newDue) throw ApiError.badRequest('approvedDueDate is required because the tenant did not propose a date');
    if (new Date(newDue) <= new Date(inv.dueDate)) throw ApiError.badRequest('approvedDueDate must be later than the current due date');
    inv.dueDate = newDue;
    inv.approvedDueDate = newDue;
  }
  inv.delayRequested = false;
  inv.delayDecision = approve ? 'approved' : 'rejected';
  inv.delayDecisionNote = note;
  inv.status = baseStatus(inv);
  await inv.save();
  await audit.record({
    actor: user,
    action: approve ? 'invoice.delay_approved' : 'invoice.delay_rejected',
    entityType: 'RentInvoice',
    entityId: inv._id,
    changes: { approvedDueDate: inv.approvedDueDate, note },
    req,
  });
  await notifications.create({
    recipient: inv.tenant,
    sender: user.id,
    type: approve ? 'rent_delay_approved' : 'rent_delay_rejected',
    title: approve ? 'Delay approved' : 'Delay rejected',
    message: approve
      ? `New due date for ${inv.invoiceNumber}: ${new Date(inv.dueDate).toISOString().slice(0, 10)}`
      : `Your delay request for ${inv.invoiceNumber} was rejected`,
    relatedEntity: inv._id,
    relatedEntityType: 'RentInvoice',
  });
  return inv.toJSON();
}

// ---------------- payments (read) ----------------

async function listPayments(user, query) {
  const filter = { ...(user.role === 'admin' ? {} : user.role === 'landlord' ? { landlord: user.id } : { tenant: user.id }) };
  if (query.status) filter.status = query.status;
  if (query.invoice) filter.invoice = query.invoice;
  return paginate(Payment, filter, query, { sortable: ['createdAt', 'amount', 'paidAt'], defaultSort: '-createdAt' }, (q) =>
    q.populate('invoice', 'invoiceNumber billingMonth status').populate('tenant', 'name email')
  );
}

async function getPayment(user, id) {
  const scope = user.role === 'admin' ? {} : user.role === 'landlord' ? { landlord: user.id } : { tenant: user.id };
  const p = await Payment.findOne({ _id: id, ...scope })
    .populate('invoice', 'invoiceNumber billingMonth status amount')
    .lean();
  if (!p) throw ApiError.notFound('Payment not found');
  return p;
}

module.exports = {
  create,
  list,
  getById,
  getScoped,
  update,
  submitClaim,
  verifyPayment,
  rejectPayment,
  requestDelay,
  decideDelay,
  listPayments,
  getPayment,
  flagOverdue,
  monthOf,
  monthBounds,
  scopeFilter,
};
