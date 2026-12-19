'use strict';
const router = require('express').Router();
const c = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');

router.use(authenticate);
router.get('/admin', authorize('dashboard:admin'), c.admin);
router.get('/landlord', authorize('dashboard:landlord'), c.landlord);
router.get('/tenant', authorize('dashboard:tenant'), c.tenant);
module.exports = router;
