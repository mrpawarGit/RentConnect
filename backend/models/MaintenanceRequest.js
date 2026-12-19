'use strict';
const mongoose = require('mongoose');

const MaintenanceRequestSchema = new mongoose.Schema(
  {
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    category: {
      type: String,
      enum: ['plumbing', 'electrical', 'hvac', 'appliances', 'general', 'structural', 'pest', 'other'],
      required: true,
    },
    urgency: { type: String, enum: ['low', 'medium', 'high', 'emergency'], default: 'low' },
    description: { type: String, required: true, maxlength: 3000 },
    attachments: [{ type: String }],
    assignedTo: {
      name: { type: String, trim: true, maxlength: 100 },
      contact: { type: String, trim: true, maxlength: 100 },
      scheduledFor: { type: Date },
    },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'scheduled', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
    },
    timeline: [
      {
        at: { type: Date, default: Date.now },
        action: {
          type: String,
          enum: ['created', 'reviewed', 'scheduled', 'in_progress', 'resolved', 'completed', 'cancelled', 'assigned', 'comment'],
          required: true,
        },
        note: { type: String, maxlength: 1000 },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        fromStatus: String,
        toStatus: String,
      },
    ],
    resolutionNotes: { type: String, maxlength: 2000 },
    completedAt: { type: Date },
    reminderSentAt: { type: Date },
  },
  { timestamps: true }
);

MaintenanceRequestSchema.index({ landlord: 1, status: 1, createdAt: -1 });
MaintenanceRequestSchema.index({ tenant: 1, createdAt: -1 });
MaintenanceRequestSchema.index({ property: 1 });

module.exports = mongoose.models.MaintenanceRequest || mongoose.model('MaintenanceRequest', MaintenanceRequestSchema);
