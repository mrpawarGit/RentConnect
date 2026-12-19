'use strict';
const db = require('../helpers/db');
const { api, actor } = require('../helpers/factory');
const svc = require('../../services/notificationService');
const Notification = require('../../models/Notification');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

const make = (recipient, n = 1, o = {}) =>
  Promise.all(
    Array.from({ length: n }, (_, i) => svc.create({ recipient, type: 'rent_due_reminder', title: `T${i}`, message: `M${i}`, ...o }))
  );

describe('notifications', () => {
  test('persist for offline users (no socket connected)', async () => {
    const u = await actor('tenant');
    await make(u.id, 2);
    expect(await Notification.countDocuments({ recipient: u.id })).toBe(2);
  });

  test('users only ever see their own; unread count; pagination', async () => {
    const a = await actor('tenant');
    const b = await actor('tenant');
    await make(a.id, 3);
    await make(b.id, 1);
    const list = await api().get('/api/v1/notifications?limit=2').set(a.auth());
    expect(list.body.data).toHaveLength(2);
    expect(list.body.meta.total).toBe(3);
    expect((await api().get('/api/v1/notifications/unread-count').set(a.auth())).body.data.unread).toBe(3);
    expect((await api().get('/api/v1/notifications/unread-count').set(b.auth())).body.data.unread).toBe(1);
  });

  test('mark read / read-all / delete; another user cannot touch my notification', async () => {
    const a = await actor('tenant');
    const b = await actor('landlord');
    const [n1] = await make(a.id, 3);
    expect((await api().patch(`/api/v1/notifications/${n1._id}/read`).set(b.auth())).status).toBe(404);
    expect((await api().delete(`/api/v1/notifications/${n1._id}`).set(b.auth())).status).toBe(404);
    expect(await Notification.countDocuments({ _id: n1._id })).toBe(1);
    expect((await api().patch(`/api/v1/notifications/${n1._id}/read`).set(a.auth())).body.data.isRead).toBe(true);
    expect((await api().get('/api/v1/notifications/unread-count').set(a.auth())).body.data.unread).toBe(2);
    expect((await api().patch('/api/v1/notifications/read-all').set(a.auth())).status).toBe(200);
    expect((await api().get('/api/v1/notifications/unread-count').set(a.auth())).body.data.unread).toBe(0);
    expect((await api().get('/api/v1/notifications?unread=true').set(a.auth())).body.data).toHaveLength(0);
    expect((await api().delete(`/api/v1/notifications/${n1._id}`).set(a.auth())).status).toBe(200);
    expect(await Notification.countDocuments({ recipient: a.id })).toBe(2);
  });

  test('dedupeKey makes reminders idempotent', async () => {
    const a = await actor('tenant');
    await make(a.id, 1, { dedupeKey: 'reminder:inv1' });
    expect(
      await svc.create({ recipient: a.id, type: 'rent_due_reminder', title: 'x', message: 'y', dedupeKey: 'reminder:inv1' })
    ).toBeNull();
    expect(await Notification.countDocuments({ recipient: a.id })).toBe(1);
  });

  test('requires authentication', async () => {
    expect((await api().get('/api/v1/notifications')).status).toBe(401);
  });
});
