'use strict';
const router = require('express').Router();
const c = require('../controllers/maintenanceController');
const v = require('../validators/maintenanceValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const { upload } = require('../middleware/uploadMiddleware');

router.use(authenticate);
const readers = ['maintenance:read:own', 'maintenance:read:any'];
router.post('/', authorize('maintenance:create'), upload('maintenance', { field: 'files', maxCount: 5 }), validate(v.create), c.create);
router.get('/', authorize(...readers), validate(v.list), c.list);
router.get('/:id', authorize(...readers), validate(v.id), c.get);
// landlords drive the workflow; tenants may only cancel their own pending request (enforced in service)
router.patch('/:id/status', authorize('maintenance:update', 'maintenance:comment'), validate(v.status), c.updateStatus);
router.post('/:id/comments', authorize('maintenance:comment', 'maintenance:update'), validate(v.comment), c.comment);
router.post('/:id/assign', authorize('maintenance:assign'), validate(v.assign), c.assign);

module.exports = router;
