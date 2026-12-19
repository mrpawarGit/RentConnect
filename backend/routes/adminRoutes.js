'use strict';
const router = require('express').Router();
const c = require('../controllers/adminController');
const v = require('../validators/userValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { requireRole } = require('../middleware/authorize');

router.use(authenticate, requireRole(['admin']));

router.get('/users', validate(v.list), c.listUsers);
router.post('/users', validate(v.create), c.createUser);
router.get('/users/:id', validate(v.id), c.getUser);
router.patch('/users/:id', validate(v.update), c.updateUser);
router.patch('/users/:id/status', validate(v.status), c.setStatus);
router.patch('/users/:id/role', validate(v.role), c.setRole);

// ---- platform-wide read access (same scoped services, admin scope = everything) ----
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const dashboard = require('../services/dashboardService');
const properties = require('../services/propertyService');
const invoices = require('../services/invoiceService');
const maintenance = require('../services/maintenanceService');
const auditSvc = require('../services/auditService');
const pv = require('../validators/propertyValidator');
const iv = require('../validators/invoiceValidator');
const mv = require('../validators/maintenanceValidator');
const page = (res, label, { items, meta }) => R.ok(res, items, label, meta);

router.get(
  '/dashboard',
  asyncHandler(async (_req, res) => R.ok(res, await dashboard.admin()))
);
router.get(
  '/properties',
  validate(pv.list),
  asyncHandler(async (req, res) => page(res, 'Properties fetched', await properties.list(req.user, req.query)))
);
router.get(
  '/properties/:id',
  validate(pv.id),
  asyncHandler(async (req, res) => R.ok(res, await properties.getById(req.user, req.params.id)))
);
router.patch(
  '/properties/:id/status',
  validate(pv.adminStatus),
  asyncHandler(async (req, res) =>
    R.ok(res, await properties.adminSetStatus(req.user, req.params.id, req.body.status, req), 'Property status updated')
  )
);
router.get(
  '/invoices',
  validate(iv.list),
  asyncHandler(async (req, res) => page(res, 'Invoices fetched', await invoices.list(req.user, req.query)))
);
router.get(
  '/payments',
  validate(iv.paymentList),
  asyncHandler(async (req, res) => page(res, 'Payments fetched', await invoices.listPayments(req.user, req.query)))
);
const ownerRequests = require('../services/ownerRequestService');
router.get(
  '/owner-requests',
  validate(v.ownerRequestList),
  asyncHandler(async (req, res) => page(res, 'Owner requests fetched', await ownerRequests.list(req.query)))
);
router.post(
  '/owner-requests/:id/approve',
  validate(v.id),
  asyncHandler(async (req, res) => R.ok(res, await ownerRequests.approve(req.user, req.params.id, req), 'Owner account created'))
);
router.post(
  '/owner-requests/:id/reject',
  validate(v.ownerRequestReject),
  asyncHandler(async (req, res) => R.ok(res, await ownerRequests.reject(req.user, req.params.id, req.body, req), 'Request rejected'))
);
router.get(
  '/maintenance',
  validate(mv.list),
  asyncHandler(async (req, res) => page(res, 'Maintenance requests fetched', await maintenance.list(req.user, req.query)))
);
router.get(
  '/audit-logs',
  validate(v.auditLogs),
  asyncHandler(async (req, res) => page(res, 'Audit logs fetched', await auditSvc.list(req.query)))
);

module.exports = router;
