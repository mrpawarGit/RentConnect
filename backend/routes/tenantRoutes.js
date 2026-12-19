'use strict';
const router = require('express').Router();
const c = require('../controllers/propertyController');
const authSvc = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const v = require('../validators/propertyValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize, requireRole } = require('../middleware/authorize');

router.use(authenticate);
// Tenant self-service
router.get(
  '/me',
  requireRole(['tenant']),
  asyncHandler(async (req, res) =>
    R.ok(res, { user: await authSvc.me(req.user.id), properties: await require('../services/propertyService').myTenancies(req.user.id) })
  )
);
router.get('/properties', requireRole(['tenant']), c.myTenancies);
// Landlord (and admin) tenant directory
router.get('/', authorize('tenancy:manage', 'user:manage'), validate(v.tenantsList), c.landlordTenants);
router.get('/:id', authorize('tenancy:manage', 'user:manage'), validate(v.tenantId), c.tenantDetail);

module.exports = router;
