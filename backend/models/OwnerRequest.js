'use strict';
const mongoose = require('mongoose');

/** A prospective property owner asking for a landlord account. Public sign-up still only creates tenants. */
const OwnerRequestSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 30 },
    propertyCount: { type: Number, min: 0, max: 100000 },
    message: { type: String, trim: true, maxlength: 1000 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    rejectionReason: { type: String, maxlength: 500 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
OwnerRequestSchema.index({ status: 1, createdAt: -1 });
// only one open request per email
OwnerRequestSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

module.exports = mongoose.models.OwnerRequest || mongoose.model('OwnerRequest', OwnerRequestSchema);
