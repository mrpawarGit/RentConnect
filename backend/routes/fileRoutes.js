'use strict';
const router = require('express').Router();
const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { authenticate } = require('../middleware/authenticate');
const { KINDS, safeResolve, urlFor } = require('../utils/fileUpload');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const Payment = require('../models/Payment');
const Message = require('../models/Message');

const party = (user, fields) => (user.role === 'admin' ? {} : { $or: fields.map((f) => ({ [f]: user.id })) });

/** A private file is only served if a DB record that references it is visible to the caller. */
async function authorised(user, kind, url) {
  if (kind === 'maintenance') return MaintenanceRequest.exists({ attachments: url, ...party(user, ['tenant', 'landlord']) });
  if (kind === 'payment-proofs') return Payment.exists({ proofAttachment: url, ...party(user, ['tenant', 'landlord']) });
  if (kind === 'chat')
    return user.role === 'admin' ? false : Message.exists({ attachments: url, $or: [{ from: user.id }, { to: user.id }] });
  return false;
}

router.get(
  '/:kind/:filename',
  authenticate,
  asyncHandler(async (req, res) => {
    const { kind, filename } = req.params;
    const cfg = KINDS[kind];
    if (!cfg || cfg.public) throw ApiError.notFound('File not found');
    const full = safeResolve(kind, filename); // blocks ../ traversal and odd characters
    if (!full || !fs.existsSync(full)) throw ApiError.notFound('File not found');
    if (!(await authorised(req.user, kind, urlFor(kind, filename)))) throw ApiError.notFound('File not found'); // 404: do not confirm existence
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
    return res.sendFile(full);
  })
);

module.exports = router;
