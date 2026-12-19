'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const users = require('../services/userService');

exports.updateMe = asyncHandler(async (req, res) => R.ok(res, await users.updateProfile(req.user.id, req.body), 'Profile updated'));
