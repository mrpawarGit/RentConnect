'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/notificationService');

exports.list = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.list(req.user.id, req.query);
  R.ok(res, items, 'Notifications fetched', meta);
});
exports.unreadCount = asyncHandler(async (req, res) => R.ok(res, { unread: await svc.unreadCount(req.user.id) }));
exports.markRead = asyncHandler(async (req, res) =>
  R.ok(res, await svc.markRead(req.user.id, req.params.id), 'Notification marked as read')
);
exports.markAllRead = asyncHandler(async (req, res) => R.ok(res, await svc.markAllRead(req.user.id), 'All notifications marked as read'));
exports.remove = asyncHandler(async (req, res) => {
  await svc.remove(req.user.id, req.params.id);
  R.ok(res, {}, 'Notification deleted');
});
