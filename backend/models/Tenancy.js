'use strict';
const mongoose = require('mongoose');

/** Tenancy history: nothing is lost when a tenant is removed from a property. */
const TenancySchema = new mongoose.Schema(
  {
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['active', 'ended'], default: 'active' },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, default: null },
    endedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// Only one ACTIVE tenancy per (property, tenant)
TenancySchema.index({ property: 1, tenant: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
TenancySchema.index({ landlord: 1, status: 1 });
TenancySchema.index({ tenant: 1, status: 1 });

module.exports = mongoose.models.Tenancy || mongoose.model('Tenancy', TenancySchema);
