'use strict';
const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema(
  {
    thread: { type: mongoose.Schema.Types.ObjectId, ref: 'Thread', required: true },
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, trim: true, default: '', maxlength: 4000 },
    attachments: [{ type: String }],
    clientMessageId: { type: String, maxlength: 64 }, // idempotency key supplied by the sender
    deliveredAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

MessageSchema.index({ thread: 1, createdAt: -1 });
MessageSchema.index({ to: 1, readAt: 1 });
MessageSchema.index(
  { thread: 1, from: 1, clientMessageId: 1 },
  { unique: true, partialFilterExpression: { clientMessageId: { $type: 'string' } } }
);

module.exports = mongoose.models.Message || mongoose.model('Message', MessageSchema);
