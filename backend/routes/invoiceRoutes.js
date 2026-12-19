'use strict';
const router = require('express').Router();
const c = require('../controllers/rentInvoiceController');
const v = require('../validators/invoiceValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const { upload } = require('../middleware/uploadMiddleware');
const reports = require('../controllers/reportController');
const rv = require('../validators/reportValidator');

router.use(authenticate);
const readers = ['invoice:read:own', 'invoice:read:any', 'invoice:read:assigned'];
router.post('/', authorize('invoice:create'), validate(v.create), c.create);
router.get('/', authorize(...readers), validate(v.list), c.list);
router.get('/:id', authorize(...readers), validate(v.id), c.get);
router.get('/:id/document', authorize(...readers), validate(rv.document), reports.invoiceDocument);
router.patch('/:id', authorize('invoice:update:own', 'invoice:correct'), validate(v.update), c.update);

// tenant actions
router.post(
  '/:id/payment-claims',
  authorize('payment:claim'),
  upload('payment-proofs', { field: 'proof', maxCount: 1 }),
  validate(v.claim),
  c.claim
);
router.post('/:id/delay-requests', authorize('delay:request'), validate(v.delayRequest), c.delayRequest);
// landlord (or admin for verification) actions
router.post('/:id/verify-payment', authorize('payment:verify'), validate(v.verify), c.verify);
router.post('/:id/reject-payment', authorize('payment:verify'), validate(v.reject), c.reject);
router.post('/:id/approve-delay', authorize('delay:decide'), validate(v.approveDelay), c.approveDelay);
router.post('/:id/reject-delay', authorize('delay:decide'), validate(v.rejectDelay), c.rejectDelay);

module.exports = router;
