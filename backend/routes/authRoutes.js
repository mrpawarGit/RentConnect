'use strict';
const router = require('express').Router();
const c = require('../controllers/authController');
const v = require('../validators/authValidator');
const validate = require('../middleware/validate');
const { authenticateAllowPasswordChange } = require('../middleware/authenticate');
const { authLimiter } = require('../middleware/rateLimiter');

router.post('/register', authLimiter, validate(v.register), c.register);
router.post('/login', authLimiter, validate(v.login), c.login);
router.post('/refresh', authLimiter, validate(v.refresh), c.refresh);
router.post('/logout', validate(v.logout), c.logout);
router.post('/logout-all', authenticateAllowPasswordChange, c.logoutAll);
router.get('/me', authenticateAllowPasswordChange, c.me);
router.post('/change-password', authenticateAllowPasswordChange, validate(v.changePassword), c.changePassword);
const ownerRequests = require('../services/ownerRequestService');
const uv = require('../validators/userValidator');
const asyncHandler = require('../utils/asyncHandler');
router.post(
  '/owner-requests',
  authLimiter,
  validate(uv.ownerRequest),
  asyncHandler(async (req, res) => {
    const r = await ownerRequests.submit(req.body);
    res.status(201).json({ success: true, message: r.message, data: {} });
  })
);
router.post('/forgot-password', authLimiter, validate(v.forgotPassword), c.forgotPassword);
router.post('/reset-password', authLimiter, validate(v.resetPassword), c.resetPassword);

module.exports = router;
