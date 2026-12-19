'use strict';
const db = require('../helpers/db');
const { api, actor, adminActor } = require('../helpers/factory');
const { seedAdmin, validateProductionPassword } = require('../../seeders/adminSeeder');
const User = require('../../models/User');
const AuditLog = require('../../models/AuditLog');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);
const quiet = () => {};

describe('admin seeder', () => {
  test('creates the admin with a bcrypt hash, active, must change password', async () => {
    const r = await seedAdmin({ email: 'admin@email.com', password: '123456', name: 'System Admin', log: quiet });
    expect(r.created).toBe(true);
    const u = await User.findOne({ email: 'admin@email.com' }).select('+password');
    expect(u.role).toBe('admin');
    expect(u.status).toBe('active');
    expect(u.mustChangePassword).toBe(true);
    expect(u.password).not.toBe('123456');
    expect(await u.comparePassword('123456')).toBe(true);
  });

  test('is idempotent: no duplicate, existing password untouched', async () => {
    await seedAdmin({ email: 'admin@email.com', password: '123456', log: quiet });
    const before = (await User.findOne({ email: 'admin@email.com' }).select('+password')).password;
    const r = await seedAdmin({ email: 'admin@email.com', password: 'SomethingElse9!', log: quiet });
    expect(r.created).toBe(false);
    expect(await User.countDocuments({ role: 'admin' })).toBe(1);
    expect((await User.findOne({ email: 'admin@email.com' }).select('+password')).password).toBe(before);
  });

  test('production rejects the weak default and weak passwords', async () => {
    await expect(seedAdmin({ password: '123456', production: true, log: quiet })).rejects.toThrow(/weak/);
    await expect(seedAdmin({ password: 'short', production: true, log: quiet })).rejects.toThrow(/12 characters/);
    expect(validateProductionPassword('Str0ng!Passw0rd#2026')).toBeNull();
    expect(await User.countDocuments()).toBe(0);
  });

  test('seeded admin can log in and is forced to change the password first', async () => {
    await seedAdmin({ email: 'admin@email.com', password: '123456', log: quiet });
    const login = await api().post('/api/v1/auth/login').send({ email: 'admin@email.com', password: '123456' });
    expect(login.status).toBe(200);
    expect(login.body.data.mustChangePassword).toBe(true);
    const h = { Authorization: `Bearer ${login.body.data.accessToken}` };
    expect((await api().get('/api/v1/admin/users').set(h)).status).toBe(403);
    expect(
      (await api().post('/api/v1/auth/change-password').set(h).send({ currentPassword: '123456', newPassword: 'Str0ngPassw0rd' })).status
    ).toBe(200);
  });

  test('starting the app does not create an admin', async () => {
    require('../../app');
    expect(await User.countDocuments({ role: 'admin' })).toBe(0);
  });
});

describe('admin API access control', () => {
  test('unauthenticated, tenant and landlord are rejected', async () => {
    expect((await api().get('/api/v1/admin/users')).status).toBe(401);
    for (const role of ['tenant', 'landlord']) {
      const a = await actor(role);
      expect((await api().get('/api/v1/admin/users').set(a.auth())).status).toBe(403);
      expect((await api().post('/api/v1/admin/users').set(a.auth()).send({})).status).toBe(403);
    }
  });

  test('public registration can never produce an admin', async () => {
    await api().post('/api/v1/auth/register').send({ name: 'Eve Evil', email: 'eve@test.com', password: 'Passw0rd1', role: 'admin' });
    expect(await User.countDocuments({ role: 'admin' })).toBe(0);
  });
});

describe('admin user management', () => {
  test('creates landlord/tenant accounts (temp password, audited) but never admins', async () => {
    const admin = await adminActor();
    const ok = await api()
      .post('/api/v1/admin/users')
      .set(admin.auth())
      .send({ name: 'Larry Land', email: 'larry@test.com', password: 'Temp12345', role: 'landlord' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.mustChangePassword).toBe(true);
    expect(ok.body.data.password).toBeUndefined();
    expect(await AuditLog.countDocuments({ action: 'user.created', actor: admin.id })).toBe(1);
    const bad = await api()
      .post('/api/v1/admin/users')
      .set(admin.auth())
      .send({ name: 'Nope Admin', email: 'a2@test.com', password: 'Temp12345', role: 'admin' });
    expect(bad.status).toBe(400);
  });

  test('search, filter and pagination', async () => {
    const admin = await adminActor();
    await actor('tenant', { name: 'Alice Smith', email: 'alice@test.com' });
    await actor('landlord', { name: 'Bob Jones', email: 'bob@test.com' });
    const q = await api().get('/api/v1/admin/users?q=alice').set(admin.auth());
    expect(q.body.data).toHaveLength(1);
    const f = await api().get('/api/v1/admin/users?role=landlord&limit=1').set(admin.auth());
    expect(f.body.data).toHaveLength(1);
    expect(f.body.meta.total).toBe(1);
    // regex injection is escaped, not executed
    expect((await api().get('/api/v1/admin/users?q=.*').set(admin.auth())).body.data).toHaveLength(0);
  });

  test('suspend blocks login and kills sessions; restore re-enables; both audited', async () => {
    const admin = await adminActor();
    const t = await actor('tenant');
    const s = await api().patch(`/api/v1/admin/users/${t.id}/status`).set(admin.auth()).send({ status: 'suspended' });
    expect(s.status).toBe(200);
    expect((await api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken })).status).toBe(401);
    expect((await api().post('/api/v1/auth/login').send({ email: t.user.email, password: t.password })).status).toBe(403);
    await api().patch(`/api/v1/admin/users/${t.id}/status`).set(admin.auth()).send({ status: 'active' });
    expect((await api().post('/api/v1/auth/login').send({ email: t.user.email, password: t.password })).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: { $in: ['user.suspended', 'user.restored'] } })).toBe(2);
  });

  test('role change works for tenant->landlord, cannot target admin, is audited', async () => {
    const admin = await adminActor();
    const t = await actor('tenant');
    expect((await api().patch(`/api/v1/admin/users/${t.id}/role`).set(admin.auth()).send({ role: 'landlord' })).status).toBe(200);
    expect((await User.findById(t.id)).role).toBe('landlord');
    expect((await api().patch(`/api/v1/admin/users/${t.id}/role`).set(admin.auth()).send({ role: 'admin' })).status).toBe(400);
    expect(await AuditLog.countDocuments({ action: 'user.role_changed' })).toBe(1);
  });

  test('the last active admin cannot be suspended, demoted or self-modified', async () => {
    const admin = await adminActor();
    expect((await api().patch(`/api/v1/admin/users/${admin.id}/status`).set(admin.auth()).send({ status: 'suspended' })).status).toBe(422);
    expect((await api().patch(`/api/v1/admin/users/${admin.id}/role`).set(admin.auth()).send({ role: 'tenant' })).status).toBe(422);
    expect((await User.findById(admin.id)).status).toBe('active');
  });

  test('another admin may be demoted only while one other active admin remains', async () => {
    const admin = await adminActor();
    const second = await User.create({ name: 'Second Admin', email: 'a2@test.com', password: 'Passw0rd1', role: 'admin' });
    expect((await api().patch(`/api/v1/admin/users/${second._id}/role`).set(admin.auth()).send({ role: 'tenant' })).status).toBe(200);
  });

  test('user detail includes activity and rejects malformed ids', async () => {
    const admin = await adminActor();
    const t = await actor('tenant');
    const ok = await api().get(`/api/v1/admin/users/${t.id}`).set(admin.auth());
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.password).toBeUndefined();
    expect((await api().get('/api/v1/admin/users/not-an-id').set(admin.auth())).status).toBe(400);
  });
});
