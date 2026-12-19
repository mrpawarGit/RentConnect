'use strict';
const router = require('express').Router();
const Joi = require('joi');
const c = require('../controllers/notificationController');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { pagination, idParam } = require('../validators/common');
const { TYPES } = require('../models/Notification');

router.use(authenticate);
router.get('/', validate({ query: Joi.object({ ...pagination, unread: Joi.boolean(), type: Joi.string().valid(...TYPES) }) }), c.list);
router.get('/unread-count', c.unreadCount);
router.patch('/read-all', c.markAllRead); // before /:id/read
router.patch('/:id/read', validate({ params: idParam }), c.markRead);
router.delete('/:id', validate({ params: idParam }), c.remove);
module.exports = router;
