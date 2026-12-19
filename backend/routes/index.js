'use strict';
const router = require('express').Router();
const env = require('../config/env');
const devMailbox = require('../services/devMailbox');

router.use('/auth', require('./authRoutes'));
router.use('/admin', require('./adminRoutes'));
router.use('/users', require('./userRoutes'));
router.use('/properties', require('./propertyRoutes'));
router.use('/tenants', require('./tenantRoutes'));
router.use('/invoices', require('./invoiceRoutes'));
router.use('/payments', require('./paymentRoutes'));
router.use('/maintenance', require('./maintenanceRoutes'));
router.use('/notifications', require('./notificationRoutes'));
router.use('/chat', require('./chatRoutes'));
router.use('/dashboard', require('./dashboardRoutes'));
router.use('/reports', require('./reportRoutes'));
router.use('/files', require('./fileRoutes'));

// Development-only: inspect password reset links locally (no email provider needed)
if (!env.isProd) {
  router.get('/dev/mailbox', (_req, res) => res.json({ success: true, message: 'dev mailbox', data: devMailbox.list() }));
}
module.exports = router;
