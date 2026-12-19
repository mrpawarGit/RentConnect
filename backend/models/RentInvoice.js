'use strict';
const mongoose = require('mongoose');

const RentInvoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, unique: true, sparse: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    billingMonth: { type: String, match: /^\d{4}-(0[1-9]|1[0-2])$/ }, // "YYYY-MM"
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD' },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['unpaid', 'pending_verification', 'paid', 'overdue', 'delayed'],
      default: 'unpaid',
    },
    notes: { type: String, maxlength: 1000 },
    delayRequested: { type: Boolean, default: false },
    delayReason: { type: String, maxlength: 1000 },
    requestedDueDate: { type: Date },
    approvedDueDate: { type: Date },
    delayDecision: { type: String, enum: ['approved', 'rejected', null], default: null },
    delayDecisionNote: { type: String, maxlength: 500 },
    statusBeforeDelay: { type: String },
    paidAt: { type: Date, default: null },
    reminderSentAt: { type: Date, default: null },
    generatedBy: { type: String, enum: ['manual', 'job'], default: 'manual' },
  },
  { timestamps: true }
);

// one invoice per tenant, property and billing month
RentInvoiceSchema.index(
  { tenant: 1, property: 1, billingMonth: 1 },
  { unique: true, partialFilterExpression: { billingMonth: { $type: 'string' } } }
);
RentInvoiceSchema.index({ tenant: 1, dueDate: 1 });
RentInvoiceSchema.index({ landlord: 1, status: 1, dueDate: -1 });
RentInvoiceSchema.index({ status: 1, dueDate: 1 });

// legacy alias: old frontend reads `newDueDate`
RentInvoiceSchema.virtual('newDueDate').get(function newDueDate() {
  return this.approvedDueDate || this.requestedDueDate;
});
RentInvoiceSchema.set('toJSON', {
  virtuals: true,
  transform: (_d, r) => {
    delete r.id;
    delete r.__v;
    return r;
  },
});
RentInvoiceSchema.set('toObject', { virtuals: true });

module.exports = mongoose.models.RentInvoice || mongoose.model('RentInvoice', RentInvoiceSchema);
