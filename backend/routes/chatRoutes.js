'use strict';
const router = require('express').Router();
const c = require('../controllers/chatController');
const v = require('../validators/chatValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/authorize');
const { upload } = require('../middleware/uploadMiddleware');

router.use(authenticate, authorize('chat:use'));
router.get('/threads', c.listThreads);
router.post('/threads', validate(v.ensure), c.ensureThread);
router.post('/threads/ensure', validate(v.ensure), c.ensureThread); // legacy alias
router.get('/threads/:id/messages', validate(v.messages), c.messages);
router.post('/threads/:id/messages', validate(v.send), c.send);
router.post('/threads/:id/read', validate(v.id), c.markThreadRead);
router.patch('/messages/:id/read', validate(v.id), c.markMessageRead);
router.get('/unread', c.unread);
router.get('/partners', c.partners);
router.post('/attachments', upload('chat', { field: 'files', maxCount: 5 }), c.attachments);
module.exports = router;
