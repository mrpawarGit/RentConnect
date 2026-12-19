'use strict';
const mongoose = require('mongoose');

const PropertySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, trim: true, maxlength: 3000 },
    propertyType: {
      type: String,
      enum: ['apartment', 'house', 'condo', 'studio', 'room', 'commercial', 'other'],
      default: 'apartment',
    },
    rentAmount: { type: Number, required: true, min: 0 },
    bedrooms: { type: Number, min: 0, default: 0 },
    bathrooms: { type: Number, min: 0, default: 0 },
    amenities: [{ type: String, trim: true, maxlength: 60 }],
    images: [{ type: String }],
    landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Active tenants (denormalised for frontend compatibility). History lives in Tenancy.
    tenants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: ['available', 'occupied', 'inactive'], default: 'available', index: true },
    // Per-property automatic invoice generation settings
    rentSettings: {
      autoGenerate: { type: Boolean, default: false },
      billingDay: { type: Number, min: 1, max: 28, default: 1 },
      dueDaysAfterBilling: { type: Number, min: 0, max: 60, default: 7 },
    },
    deactivatedAt: { type: Date, default: null },
    deactivatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

PropertySchema.index({ landlord: 1, status: 1, createdAt: -1 });
PropertySchema.index({ tenants: 1 });
PropertySchema.index({ title: 'text', address: 'text' });

module.exports = mongoose.models.Property || mongoose.model('Property', PropertySchema);
