'use strict';
const router = require('express').Router();
const c = require('../controllers/paymentController');
const v = require('../validators/invoiceValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');

router.use(authenticate, authorize('payment:read:own', 'payment:read:any'));
router.get('/', validate(v.paymentList), c.list);
router.get('/:id', validate(v.id), c.get);
module.exports = router;
