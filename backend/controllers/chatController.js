'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/chatService');

exports.listThreads = asyncHandler(async (req, res) => R.ok(res, await svc.listThreads(req.user)));
exports.ensureThread = asyncHandler(async (req, res) => R.ok(res, await svc.ensureThread(req.user, req.body), 'Thread ready'));
exports.messages = asyncHandler(async (req, res) => R.ok(res, await svc.getMessages(req.user, req.params.id, req.query)));
exports.send = asyncHandler(async (req, res) =>
  R.created(res, (await svc.sendMessage(req.user, req.params.id, req.body)).message, 'Message sent')
);
exports.markThreadRead = asyncHandler(async (req, res) => R.ok(res, await svc.markThreadRead(req.user, req.params.id), 'Marked as read'));
exports.markMessageRead = asyncHandler(async (req, res) => R.ok(res, await svc.markMessageRead(req.user, req.params.id), 'Marked as read'));
exports.unread = asyncHandler(async (req, res) => R.ok(res, await svc.unreadSummary(req.user)));
exports.partners = asyncHandler(async (req, res) => R.ok(res, await svc.partners(req.user)));
exports.attachments = asyncHandler(async (req, res) => R.created(res, { attachments: req.uploadedUrls || [] }, 'Files uploaded'));
