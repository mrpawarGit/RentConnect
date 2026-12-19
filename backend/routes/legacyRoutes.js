'use strict';
/**
 * Compatibility aliases for the ORIGINAL (pre-v1) API: same URLs, same request fields and the
 * same bare response shapes the existing frontend expects. Every handler delegates to the same
 * services as /api/v1, so authorization and validation are identical. See docs/API_MIGRATION.md
 * for the (few) intentional behaviour changes.
 */
const router = require('express').Router();
const Joi = require('joi');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { requireRole } = require('../middleware/authorize');
const { upload } = require('../middleware/uploadMiddleware');
const { authLimiter } = require('../middleware/rateLimiter');
const authSvc = require('../services/authService');
const propertySvc = require('../services/propertyService');
const invoiceSvc = require('../services/invoiceService');
const maintSvc = require('../services/maintenanceService');
const chatSvc = require('../services/chatService');
const dashSvc = require('../services/dashboardService');
const av = require('../validators/authValidator');
const pv = require('../validators/propertyValidator');
const iv = require('../validators/invoiceValidator');
const mv = require('../validators/maintenanceValidator');
const cv = require('../validators/chatValidator');
const { removeFiles } = require('../utils/fileUpload');

const j = (fn) => asyncHandler(async (req, res) => res.json(await fn(req, res)));
const legacyUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

/* ---------------- /api/auth ---------------- */
router.post(
  '/auth/register',
  authLimiter,
  asyncHandler(async (req, res, next) => {
    // The old API let anyone self-register as landlord. That is now an admin-only action.
    if (req.body && ['landlord', 'admin'].includes(String(req.body.role).toLowerCase())) {
      return next(ApiError.forbidden('Landlord accounts are created by an administrator. Public registration is for tenants only.'));
    }
    return next();
  }),
  validate(av.register),
  j(async (req, res) => {
    const r = await authSvc.register(req.body, req);
    res.status(201);
    return { token: r.token, refreshToken: r.refreshToken, user: legacyUser(r.user) };
  })
);
router.post(
  '/auth/login',
  authLimiter,
  validate(av.login),
  j(async (req) => {
    const r = await authSvc.login(req.body, req);
    return { token: r.token, refreshToken: r.refreshToken, mustChangePassword: r.mustChangePassword, user: legacyUser(r.user) };
  })
);

/* ---------------- /api/properties ---------------- */
const landlordOnly = [authenticate, requireRole(['landlord'])];
router.post(
  '/properties',
  ...landlordOnly,
  validate(pv.create),
  j(async (req, res) => {
    res.status(201);
    return propertySvc.create(req.user, req.body, req);
  })
);
router.get(
  '/properties',
  ...landlordOnly,
  j(async (req) => (await propertySvc.list(req.user, { limit: 100 })).items)
);
router.patch(
  '/properties/:id',
  ...landlordOnly,
  validate(pv.update),
  j((req) => propertySvc.update(req.user, req.params.id, req.body, req))
);
router.delete(
  '/properties/:id',
  ...landlordOnly,
  validate(pv.id),
  j(async (req) => {
    await propertySvc.remove(req.user, req.params.id, req);
    return { ok: true };
  })
);
router.post(
  '/properties/:id/tenants',
  ...landlordOnly,
  validate(pv.addTenant),
  j((req) => propertySvc.addTenant(req.user, req.params.id, req.body, req))
);
router.delete(
  '/properties/:id/tenants/:tenantId',
  ...landlordOnly,
  validate(pv.removeTenant),
  j((req) => propertySvc.removeTenant(req.user, req.params.id, req.params.tenantId, req))
);

const legacyLandlordDash = async (req) => {
  const d = await dashSvc.landlord(req.user.id);
  const { items: properties } = await propertySvc.list(req.user, { limit: 100 });
  const { items: recentRequests } = await maintSvc.list(req.user, { limit: 5 });
  return { ok: true, message: 'Landlord dashboard data', userId: req.user.id, ...d, properties, recentRequests, notices: [] };
};
const legacyTenantDash = async (req) => {
  const d = await dashSvc.tenant(req.user.id);
  const { notifications, ...rest } = d;
  return {
    ok: true,
    message: 'Tenant dashboard data',
    userId: req.user.id,
    ...rest,
    recentInvoices: (await invoiceSvc.list(req.user, { limit: 5 })).items,
    notices: notifications.recent,
  };
};
router.get('/properties/landlord/dashboard', ...landlordOnly, j(legacyLandlordDash));
router.get('/properties/tenant/dashboard', authenticate, requireRole(['tenant']), j(legacyTenantDash));
router.get('/landlord/dashboard', ...landlordOnly, j(legacyLandlordDash));
router.get('/tenant/dashboard', authenticate, requireRole(['tenant']), j(legacyTenantDash));

/* ---------------- /api/payments ---------------- */
const tenantOnly = [authenticate, requireRole(['tenant'])];
router.get(
  '/payments/tenant',
  ...tenantOnly,
  j(async (req) => (await invoiceSvc.list(req.user, { limit: 100, sort: 'dueDate' })).items)
);
router.get(
  '/payments/landlord',
  ...landlordOnly,
  j(async (req) => (await invoiceSvc.list(req.user, { limit: 100 })).items)
);
router.post(
  '/payments/invoice',
  ...landlordOnly,
  validate(iv.create),
  j(async (req, res) => {
    res.status(201);
    return invoiceSvc.create(req.user, req.body, req);
  })
);
// SECURITY CHANGE: "mark paid" no longer pays the invoice. It files a claim that a landlord must verify.
router.post(
  '/payments/invoice/:id/paid',
  ...tenantOnly,
  validate(iv.id),
  j(async (req) => {
    const payment = await invoiceSvc.submitClaim(
      req.user,
      req.params.id,
      {
        method: 'other',
        transactionReference: 'tenant-marked (no reference)',
        note: 'Marked paid by tenant, awaiting landlord verification',
      },
      null,
      req
    );
    return { invoice: await invoiceSvc.getScoped(req.user, req.params.id, { populate: false }), payment, pendingVerification: true };
  })
);
router.post(
  '/payments/invoice/:id/delay',
  ...tenantOnly,
  validate({
    params: iv.id.params,
    body: Joi.object({ reason: Joi.string().allow('').max(1000).default('No reason given'), newDueDate: Joi.date().iso() }),
  }),
  j((req) =>
    invoiceSvc.requestDelay(
      req.user,
      req.params.id,
      { reason: req.body.reason || 'No reason given', requestedDueDate: req.body.newDueDate },
      req
    )
  )
);
router.post(
  '/payments/invoice/:id/approve-delay',
  ...landlordOnly,
  validate({ params: iv.id.params, body: Joi.object({ approve: Joi.boolean().default(true), newDueDate: Joi.date().iso() }) }),
  j((req) => invoiceSvc.decideDelay(req.user, req.params.id, req.body.approve, { approvedDueDate: req.body.newDueDate }, req))
);

/* ---------------- /api/maintenance ---------------- */
router.post(
  '/maintenance',
  ...tenantOnly,
  upload('maintenance', { field: 'files', maxCount: 5 }),
  validate(mv.create),
  j(async (req, res) => {
    try {
      const d = await maintSvc.create(req.user, req.body, req.uploadedUrls || [], req);
      res.status(201);
      return d;
    } catch (e) {
      removeFiles(req.files);
      throw e;
    }
  })
);
router.get(
  '/maintenance/mine',
  ...tenantOnly,
  j(async (req) => (await maintSvc.list(req.user, { limit: 100 })).items)
);
router.get(
  '/maintenance/landlord',
  ...landlordOnly,
  j(async (req) => (await maintSvc.list(req.user, { limit: 100 })).items)
);
router.patch(
  '/maintenance/:id/status',
  ...landlordOnly,
  validate(mv.status),
  j((req) => maintSvc.updateStatus(req.user, req.params.id, req.body, req))
);

/* ---------------- /api/chat ---------------- */
router.get(
  '/chat/threads',
  authenticate,
  j((req) => chatSvc.listThreads(req.user))
);
router.get(
  '/chat/threads/:id/messages',
  authenticate,
  validate(cv.messages),
  j((req) => chatSvc.getMessages(req.user, req.params.id, req.query))
);
router.post(
  '/chat/threads/:id/messages',
  authenticate,
  validate(cv.send),
  j(async (req) => (await chatSvc.sendMessage(req.user, req.params.id, req.body)).message)
);
router.post(
  '/chat/threads/:id/read',
  authenticate,
  validate(cv.id),
  j(async (req) => {
    await chatSvc.markThreadRead(req.user, req.params.id);
    return { ok: true };
  })
);
router.get(
  '/chat/partners',
  authenticate,
  j((req) => chatSvc.partners(req.user))
);
router.post(
  '/chat/threads/ensure',
  authenticate,
  validate(cv.ensure),
  j((req) => chatSvc.ensureThread(req.user, req.body))
);
router.post(
  '/chat/thread',
  authenticate,
  validate(cv.ensure),
  j((req) => chatSvc.ensureThread(req.user, req.body))
);

// Files uploaded by the old API lived at /uploads/<name> and were public. They are now private.
router.get('/uploads/:name', (_req, _res, next) =>
  next(ApiError.notFound('Files moved: authenticated access is now at /api/v1/files/maintenance/<name> (run npm run migrate)'))
);

module.exports = router;
