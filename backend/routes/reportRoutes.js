'use strict';
const router = require('express').Router();
const c = require('../controllers/reportController');
const v = require('../validators/reportValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');

router.use(authenticate, authorize('report:platform', 'report:landlord', 'report:tenant'));
router.get('/rent', validate(v.report), c.rent);
router.get('/overdue', validate(v.report), c.overdue);
router.get('/occupancy', validate(v.report), c.occupancy);
router.get('/maintenance', validate(v.report), c.maintenance);
router.get('/payments', validate(v.report), c.payments);
module.exports = router;
