'use strict';
const router = require('express').Router();
const c = require('../controllers/userController');
const v = require('../validators/userValidator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/authenticate');

router.patch('/me', authenticate, validate(v.profile), c.updateMe);
module.exports = router;
