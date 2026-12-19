'use strict';
const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema(
  {
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'RentInvoice', required: true, index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ['cash', 'bank_transfer', 'upi', 'cheque', 'other', 'manual'], default: 'manual' },
    transactionReference: { type: String, trim: true, maxlength: 120 },
    proofAttachment: { type: String },
    note: { type: String, maxlength: 500 },
    // legacy payments (created when tenants could self-mark paid) are migrated as 'verified'
    status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending', index: true },
    paidAt: { type: Date, default: Date.now },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    rejectionReason: { type: String, maxlength: 500 },
    receipt: {
      receiptNumber: String,
      issuedAt: Date,
    },
    correctedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

PaymentSchema.index({ tenant: 1, paidAt: -1 });
PaymentSchema.index({ landlord: 1, status: 1, createdAt: -1 });
// Only one pending claim per invoice at a time
PaymentSchema.index(
  { invoice: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_claim_per_invoice' }
);

module.exports = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
