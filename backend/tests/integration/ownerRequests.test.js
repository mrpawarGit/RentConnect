'use strict';
const db = require('../helpers/db');
const { api, actor, adminActor } = require('../helpers/factory');
const User = require('../../models/User');
const OwnerRequest = require('../../models/OwnerRequest');
const AuditLog = require('../../models/AuditLog');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

const submit = (o = {}) =>
  api()
    .post('/api/v1/auth/owner-requests')
    .send({ name: 'Olivia Owner', email: 'Olivia@Test.com', phone: '555', propertyCount: 3, message: 'I rent out flats', ...o });

test('public can request owner access; always the same answer; admins are notified; no account is created', async () => {
  const admin = await adminActor();
  const r = await submit();
  expect(r.status).toBe(201);
  expect(await User.countDocuments({ role: 'landlord' })).toBe(0);
  expect((await OwnerRequest.findOne()).email).toBe('olivia@test.com');
  const n = await api().get('/api/v1/notifications').set(admin.auth());
  expect(n.body.data.map((x) => x.title)).toContain('New owner access request');
  // duplicate pending + already registered email give identical responses and create nothing extra
  const dup = await submit();
  const t = await actor('tenant');
  const reg = await submit({ email: t.user.email });
  expect(dup.body.message).toBe(r.body.message);
  expect(reg.body.message).toBe(r.body.message);
  expect(await OwnerRequest.countDocuments()).toBe(1);
});

test('validation', async () => {
  expect((await submit({ email: 'bad' })).status).toBe(400);
  expect((await submit({ name: 'x' })).status).toBe(400);
});

test('only admins see and decide requests', async () => {
  await submit();
  const l = await actor('landlord');
  const t = await actor('tenant');
  const id = String((await OwnerRequest.findOne())._id);
  for (const a of [l, t]) {
    expect((await api().get('/api/v1/admin/owner-requests').set(a.auth())).status).toBe(403);
    expect((await api().post(`/api/v1/admin/owner-requests/${id}/approve`).set(a.auth())).status).toBe(403);
  }
  expect((await api().get('/api/v1/admin/owner-requests')).status).toBe(401);
});

test('approve creates a landlord with a one-time temporary password that works and must be changed; audited', async () => {
  await submit();
  const admin = await adminActor();
  const list = await api().get('/api/v1/admin/owner-requests?status=pending').set(admin.auth());
  expect(list.body.data).toHaveLength(1);
  expect((await api().get('/api/v1/dashboard/admin').set(admin.auth())).body.data.users.pendingOwnerRequests).toBe(1);
  const id = list.body.data[0]._id;
  const ok = await api().post(`/api/v1/admin/owner-requests/${id}/approve`).set(admin.auth());
  expect(ok.status).toBe(200);
  const { temporaryPassword, user } = ok.body.data;
  expect(user.role).toBe('landlord');
  expect(temporaryPassword).toMatch(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d).{12}$/);
  const login = await api().post('/api/v1/auth/login').send({ email: 'olivia@test.com', password: temporaryPassword });
  expect(login.status).toBe(200);
  expect(login.body.data.mustChangePassword).toBe(true);
  expect(await AuditLog.countDocuments({ action: 'owner_request.approved' })).toBe(1);
  expect(JSON.stringify(await AuditLog.find().lean())).not.toContain(temporaryPassword);
  expect((await OwnerRequest.findById(id)).status).toBe('approved');
  // second approval is a conflict and never creates a second account
  expect((await api().post(`/api/v1/admin/owner-requests/${id}/approve`).set(admin.auth())).status).toBe(409);
  expect(await User.countDocuments({ role: 'landlord' })).toBe(1);
});

test('concurrent approvals create exactly one account', async () => {
  await submit();
  const admin = await adminActor();
  const id = String((await OwnerRequest.findOne())._id);
  const rs = await Promise.all([1, 2, 3].map(() => api().post(`/api/v1/admin/owner-requests/${id}/approve`).set(admin.auth())));
  expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
  expect(await User.countDocuments({ role: 'landlord' })).toBe(1);
});

test('reject needs a reason, closes the request, and allows a fresh request later', async () => {
  await submit();
  const admin = await adminActor();
  const id = String((await OwnerRequest.findOne())._id);
  expect((await api().post(`/api/v1/admin/owner-requests/${id}/reject`).set(admin.auth()).send({})).status).toBe(400);
  expect(
    (await api().post(`/api/v1/admin/owner-requests/${id}/reject`).set(admin.auth()).send({ reason: 'Incomplete details' })).status
  ).toBe(200);
  expect((await OwnerRequest.findById(id)).rejectionReason).toBe('Incomplete details');
  expect((await api().post(`/api/v1/admin/owner-requests/${id}/approve`).set(admin.auth())).status).toBe(409);
  await submit();
  expect(await OwnerRequest.countDocuments({ status: 'pending' })).toBe(1);
});
