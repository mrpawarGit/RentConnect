'use strict';
const router = require('express').Router();
const c = require('../controllers/propertyController');
const v = require('../validators/propertyValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const { upload } = require('../middleware/uploadMiddleware');

router.use(authenticate);
router.get('/', authorize('property:read:own', 'property:read:any', 'property:read:assigned'), validate(v.list), c.list);
router.post('/', authorize('property:create'), validate(v.create), c.create);
router.get('/:id', authorize('property:read:own', 'property:read:any', 'property:read:assigned'), validate(v.id), c.get);
router.patch('/:id', authorize('property:update:own'), validate(v.update), c.update);
router.delete('/:id', authorize('property:delete:own'), validate(v.id), c.remove);
router.post('/:id/reactivate', authorize('property:update:own'), validate(v.id), c.reactivate);
router.post(
  '/:id/images',
  authorize('property:update:own'),
  validate(v.id),
  upload('property-images', { field: 'images', maxCount: 5 }),
  c.addImages
);
router.post('/:id/tenants', authorize('tenancy:manage'), validate(v.addTenant), c.addTenant);
router.delete('/:id/tenants/:tenantId', authorize('tenancy:manage'), validate(v.removeTenant), c.removeTenant);

module.exports = router;
