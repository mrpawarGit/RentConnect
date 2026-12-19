'use strict';
const jwt = require('jsonwebtoken');
const db = require('../helpers/db');
const { api, createUser, login, actor } = require('../helpers/factory');
const User = require('../../models/User');
const RefreshToken = require('../../models/RefreshToken');
const devMailbox = require('../../services/devMailbox');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

const reg = (o = {}) =>
  api()
    .post('/api/v1/auth/register')
    .send({ name: 'Tina Tenant', email: 'Tina@Test.com', password: 'Passw0rd1', ...o });

describe('registration', () => {
  test('creates a tenant, normalizes email, never returns the password', async () => {
    const res = await reg();
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('tina@test.com');
    expect(res.body.data.user.role).toBe('tenant');
    expect(res.body.data.accessToken).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/"password"|\$2[aby]\$/i);
    const stored = await User.findOne({ email: 'tina@test.com' }).select('+password');
    expect(stored.password).toMatch(/^\$2[aby]\$/);
  });

  test.each(['admin', 'landlord'])('ignores client-supplied role "%s"', async (role) => {
    const res = await reg({ role });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('tenant');
    expect((await User.findOne({ email: 'tina@test.com' })).role).toBe('tenant');
  });

  test('duplicate email is rejected (case-insensitive)', async () => {
    await reg();
    const res = await reg({ email: 'TINA@test.com' });
    expect(res.status).toBe(409);
  });

  test('weak password and bad email fail validation', async () => {
    const res = await reg({ password: 'short', email: 'nope' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('login', () => {
  test('success returns tokens and safe user', async () => {
    const { user, password } = await createUser('tenant');
    const res = await api().post('/api/v1/auth/login').send({ email: user.email.toUpperCase(), password });
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.token).toBe(res.body.data.accessToken); // legacy alias
    expect(res.body.data.user.password).toBeUndefined();
    expect((await User.findById(user._id)).lastLoginAt).toBeTruthy();
  });

  test('wrong password and unknown email give the same 401', async () => {
    const { user } = await createUser('tenant');
    const a = await api().post('/api/v1/auth/login').send({ email: user.email, password: 'WrongPass1' });
    const b = await api().post('/api/v1/auth/login').send({ email: 'ghost@test.com', password: 'WrongPass1' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.message).toBe(b.body.message);
  });

  test('suspended account cannot log in, and an existing token stops working', async () => {
    const t = await actor('tenant');
    await User.updateOne({ _id: t.id }, { status: 'suspended' });
    const res = await api().post('/api/v1/auth/login').send({ email: t.user.email, password: t.password });
    expect(res.status).toBe(403);
    const me = await api().get('/api/v1/auth/me').set(t.auth());
    expect(me.status).toBe(403);
  });
});

describe('JWT handling', () => {
  test('missing / invalid / expired tokens are rejected with 401', async () => {
    expect((await api().get('/api/v1/auth/me')).status).toBe(401);
    expect((await api().get('/api/v1/auth/me').set('Authorization', 'Bearer garbage')).status).toBe(401);
    const t = await actor('tenant');
    const expired = jwt.sign({ id: t.id, role: 'tenant' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  test('token signed with another secret is rejected', async () => {
    const t = await actor('tenant');
    const forged = jwt.sign({ id: t.id, role: 'admin' }, 'other-secret-other-secret-other');
    expect((await api().get('/api/v1/auth/me').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
  });

  test('role in a still-valid token cannot escalate: DB role is used', async () => {
    const t = await actor('tenant');
    const res = await api().get('/api/v1/admin/users').set(t.auth());
    expect(res.status).toBe(403);
  });
});

describe('refresh tokens', () => {
  test('rotation: old token dies, new works, tokens are stored hashed', async () => {
    const t = await actor('tenant');
    const raw = t.refreshToken;
    expect(await RefreshToken.findOne({ tokenHash: raw })).toBeNull(); // not stored in plaintext
    const r1 = await api().post('/api/v1/auth/refresh').send({ refreshToken: raw });
    expect(r1.status).toBe(200);
    expect(r1.body.data.refreshToken).not.toBe(raw);
    const replay = await api().post('/api/v1/auth/refresh').send({ refreshToken: raw });
    expect(replay.status).toBe(401);
  });

  test('replaying a rotated token revokes the whole chain (reuse detection)', async () => {
    const t = await actor('tenant');
    const r1 = await api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken });
    await api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken }); // replay
    const r2 = await api().post('/api/v1/auth/refresh').send({ refreshToken: r1.body.data.refreshToken });
    expect(r2.status).toBe(401);
  });

  test('concurrent refresh with the same token lets exactly one win', async () => {
    const t = await actor('tenant');
    const results = await Promise.all([1, 2, 3].map(() => api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });

  test('logout revokes the refresh token; logout-all revokes every session', async () => {
    const t = await actor('tenant');
    await api().post('/api/v1/auth/logout').send({ refreshToken: t.refreshToken });
    expect((await api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken })).status).toBe(401);

    const s1 = await login(t.user.email, t.password);
    const s2 = await login(t.user.email, t.password);
    const out = await api()
      .post('/api/v1/auth/logout-all')
      .set({ Authorization: `Bearer ${s1.accessToken}` });
    expect(out.status).toBe(200);
    expect((await api().post('/api/v1/auth/refresh').send({ refreshToken: s2.refreshToken })).status).toBe(401);
  });
});

describe('change password', () => {
  test('requires the current password, revokes old sessions, accepts the new one', async () => {
    const t = await actor('tenant');
    const bad = await api()
      .post('/api/v1/auth/change-password')
      .set(t.auth())
      .send({ currentPassword: 'nope12345', newPassword: 'NewPassw0rd1' });
    expect(bad.status).toBe(400);
    const ok = await api()
      .post('/api/v1/auth/change-password')
      .set(t.auth())
      .send({ currentPassword: t.password, newPassword: 'NewPassw0rd1' });
    expect(ok.status).toBe(200);
    expect((await api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken })).status).toBe(401);
    expect((await api().post('/api/v1/auth/login').send({ email: t.user.email, password: 'NewPassw0rd1' })).status).toBe(200);
  });

  test('mustChangePassword blocks normal APIs until the password is changed', async () => {
    const { user, password } = await createUser('landlord', { mustChangePassword: true });
    const d = await login(user.email, password);
    const h = { Authorization: `Bearer ${d.accessToken}` };
    const blocked = await api().patch('/api/v1/users/me').set(h).send({ name: 'Xx' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await api().get('/api/v1/auth/me').set(h)).status).toBe(200);
    const ch = await api().post('/api/v1/auth/change-password').set(h).send({ currentPassword: password, newPassword: 'Fresh1234pw' });
    expect(ch.status).toBe(200);
    const h2 = { Authorization: `Bearer ${ch.body.data.accessToken}` };
    expect((await api().patch('/api/v1/users/me').set(h2).send({ name: 'Newname' })).status).toBe(200);
  });
});

describe('password reset', () => {
  beforeEach(() => devMailbox.clear());

  test('full flow: token is single-use, old sessions revoked, response never leaks the token', async () => {
    const t = await actor('tenant');
    const f = await api().post('/api/v1/auth/forgot-password').send({ email: t.user.email });
    expect(f.status).toBe(200);
    const mail = devMailbox.list()[0];
    expect(JSON.stringify(f.body)).not.toContain(mail.token);

    const reset = await api().post('/api/v1/auth/reset-password').send({ token: mail.token, newPassword: 'Brandnew123' });
    expect(reset.status).toBe(200);
    expect((await api().post('/api/v1/auth/reset-password').send({ token: mail.token, newPassword: 'Another1234' })).status).toBe(400);
    expect((await api().post('/api/v1/auth/refresh').send({ refreshToken: t.refreshToken })).status).toBe(401);
    expect((await api().post('/api/v1/auth/login').send({ email: t.user.email, password: 'Brandnew123' })).status).toBe(200);
  });

  test('unknown email gets the same generic answer (no enumeration)', async () => {
    const a = await api().post('/api/v1/auth/forgot-password').send({ email: 'ghost@test.com' });
    const t = await actor('tenant');
    const b = await api().post('/api/v1/auth/forgot-password').send({ email: t.user.email });
    expect(a.status).toBe(200);
    expect(a.body.message).toBe(b.body.message);
    expect(devMailbox.list()).toHaveLength(1);
  });

  test('expired token is rejected', async () => {
    const t = await actor('tenant');
    await api().post('/api/v1/auth/forgot-password').send({ email: t.user.email });
    const PasswordResetToken = require('../../models/PasswordResetToken');
    await PasswordResetToken.updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    const res = await api().post('/api/v1/auth/reset-password').send({ token: devMailbox.list()[0].token, newPassword: 'Brandnew123' });
    expect(res.status).toBe(400);
  });
});
