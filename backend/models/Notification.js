'use strict';
const mongoose = require('mongoose');

const TYPES = [
  'user_registered',
  'landlord_created',
  'property_assigned',
  'tenant_added',
  'rent_invoice_created',
  'rent_due_reminder',
  'rent_overdue',
  'payment_submitted',
  'payment_verified',
  'payment_rejected',
  'rent_delay_requested',
  'rent_delay_approved',
  'rent_delay_rejected',
  'maintenance_created',
  'maintenance_updated',
  'maintenance_completed',
  'maintenance_reminder',
  'new_message',
];

const NotificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    type: { type: String, enum: TYPES, required: true },
    title: { type: String, required: true, maxlength: 150 },
    message: { type: String, required: true, maxlength: 500 },
    relatedEntity: { type: mongoose.Schema.Types.ObjectId },
    relatedEntityType: { type: String, enum: ['User', 'Property', 'RentInvoice', 'Payment', 'MaintenanceRequest', 'Thread', 'Message'] },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    dedupeKey: { type: String }, // lets jobs avoid sending the same reminder twice
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

NotificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ createdAt: 1 });
NotificationSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });

module.exports = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
module.exports.TYPES = TYPES;
