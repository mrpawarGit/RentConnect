'use strict';
const mongoose = require('mongoose');

const ThreadSchema = new mongoose.Schema(
  {
    property: { type: mongoose.Schema.Types.ObjectId, ref: 'Property' },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    landlord: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lastMessageAt: { type: Date, default: null },
    lastMessage: { type: String, default: '' },
    unreadForTenant: { type: Number, default: 0, min: 0 },
    unreadForLandlord: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

ThreadSchema.index({ tenant: 1, landlord: 1 }, { unique: true });
ThreadSchema.index({ landlord: 1, lastMessageAt: -1 });
ThreadSchema.index({ tenant: 1, lastMessageAt: -1 });

ThreadSchema.statics.bumpUnread = async function bumpUnread(threadId, receiverRole, text = '') {
  const inc = receiverRole === 'tenant' ? 'unreadForTenant' : 'unreadForLandlord';
  await this.findByIdAndUpdate(threadId, {
    $inc: { [inc]: 1 },
    $set: { lastMessageAt: new Date(), lastMessage: String(text).substring(0, 100) },
  });
};

ThreadSchema.statics.clearUnread = async function clearUnread(threadId, viewerRole) {
  const f = viewerRole === 'tenant' ? 'unreadForTenant' : 'unreadForLandlord';
  await this.findByIdAndUpdate(threadId, { $set: { [f]: 0 } });
};

module.exports = mongoose.models.Thread || mongoose.model('Thread', ThreadSchema);
