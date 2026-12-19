'use strict';
const db = require('../helpers/db');
const { api, actor, setup, makeInvoice, dueIn } = require('../helpers/factory');
const RentInvoice = require('../../models/RentInvoice');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

describe('legacy (pre-v1) API compatibility', () => {
  test('auth: register/login keep the old { token, user } shape; landlord self-registration is refused', async () => {
    const reg = await api()
      .post('/api/auth/register')
      .send({ name: 'Old Client', email: 'old@test.com', password: 'Passw0rd1', role: 'tenant' });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();
    expect(reg.body.user).toEqual({ id: expect.any(String), name: 'Old Client', email: 'old@test.com', role: 'tenant' });
    const login = await api().post('/api/auth/login').send({ email: 'old@test.com', password: 'Passw0rd1' });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
    const bad = await api().post('/api/auth/login').send({ email: 'old@test.com', password: 'nope' });
    expect(bad.status).toBe(401);
    expect(bad.body.message).toBeTruthy();
    for (const role of ['landlord', 'admin']) {
      const r = await api()
        .post('/api/auth/register')
        .send({ name: 'Wannabe', email: `${role}@test.com`, password: 'Passw0rd1', role });
      expect(r.status).toBe(403);
    }
  });

  test('properties: bare arrays/objects, tenants by email, delete returns { ok: true }', async () => {
    const l = await actor('landlord');
    const t = await actor('tenant');
    const created = await api().post('/api/properties').set(l.auth()).send({ title: 'Legacy flat', address: '9 Old Rd', rentAmount: 700 });
    expect(created.status).toBe(201);
    expect(created.body._id).toBeTruthy();
    const withTenant = await api().post(`/api/properties/${created.body._id}/tenants`).set(l.auth()).send({ email: t.user.email });
    expect(withTenant.body.tenants[0].email).toBe(t.user.email);
    const list = await api().get('/api/properties').set(l.auth());
    expect(Array.isArray(list.body)).toBe(true);
    expect(list.body).toHaveLength(1);
    const upd = await api().patch(`/api/properties/${created.body._id}`).set(l.auth()).send({ rentAmount: 750 });
    expect(upd.body.rentAmount).toBe(750);
    await api().delete(`/api/properties/${created.body._id}/tenants/${t.id}`).set(l.auth());
    expect((await api().delete(`/api/properties/${created.body._id}`).set(l.auth())).body).toEqual({ ok: true });
  });

  test('payments: old "mark paid" now creates a pending claim instead of paying', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = await api()
      .post('/api/payments/invoice')
      .set(landlord.auth())
      .send({ tenantId: tenant.id, propertyId, amount: 100, periodStart: '2031-05-01', periodEnd: '2031-05-31', dueDate: dueIn(7) });
    expect(inv.status).toBe(201);
    const mine = await api().get('/api/payments/tenant').set(tenant.auth());
    expect(Array.isArray(mine.body)).toBe(true);
    expect(mine.body[0].property.title).toBe('Sunny Flat');
    const paid = await api().post(`/api/payments/invoice/${inv.body._id}/paid`).set(tenant.auth());
    expect(paid.status).toBe(200);
    expect(paid.body.pendingVerification).toBe(true);
    expect(paid.body.payment.status).toBe('pending');
    expect((await RentInvoice.findById(inv.body._id)).status).toBe('pending_verification');
    const land = await api().get('/api/payments/landlord').set(landlord.auth());
    expect(land.body).toHaveLength(1);
  });

  test('payments: legacy delay request and { approve, newDueDate } decision', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    const nd = dueIn(25);
    const req = await api()
      .post(`/api/payments/invoice/${inv._id}/delay`)
      .set(tenant.auth())
      .send({ reason: 'Late salary', newDueDate: nd });
    expect(req.body.status).toBe('delayed');
    expect(req.body.newDueDate).toBe(nd); // legacy field name
    const ok = await api()
      .post(`/api/payments/invoice/${inv._id}/approve-delay`)
      .set(landlord.auth())
      .send({ approve: true, newDueDate: nd });
    expect(ok.body.status).toBe('unpaid');
    expect(new Date(ok.body.dueDate).toISOString()).toBe(nd);
  });

  test('maintenance: /mine and /landlord arrays, PATCH status, multipart create', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const c = await api()
      .post('/api/maintenance')
      .set(tenant.auth())
      .field('propertyId', propertyId)
      .field('category', 'plumbing')
      .field('description', 'Dripping tap');
    expect(c.status).toBe(201);
    expect((await api().get('/api/maintenance/mine').set(tenant.auth())).body).toHaveLength(1);
    const ll = await api().get('/api/maintenance/landlord').set(landlord.auth());
    expect(ll.body[0].tenant.email).toBe(tenant.user.email);
    const st = await api()
      .patch(`/api/maintenance/${c.body._id}/status`)
      .set(landlord.auth())
      .send({ status: 'in_progress', note: 'On it' });
    expect(st.body.status).toBe('in_progress');
  });

  test('chat: bare arrays/objects for threads, partners, messages, read', async () => {
    const { landlord, tenant } = await setup();
    const partners = await api().get('/api/chat/partners').set(tenant.auth());
    expect(partners.body.partners[0].user._id).toBe(landlord.id);
    const th = await api().post('/api/chat/threads/ensure').set(tenant.auth()).send({ tenantId: tenant.id, landlordId: landlord.id });
    expect(th.body._id).toBeTruthy();
    const m = await api().post(`/api/chat/threads/${th.body._id}/messages`).set(tenant.auth()).send({ body: 'hi' });
    expect(m.body.body).toBe('hi');
    const msgs = await api().get(`/api/chat/threads/${th.body._id}/messages`).set(landlord.auth());
    expect(msgs.body).toHaveLength(1);
    expect((await api().post(`/api/chat/threads/${th.body._id}/read`).set(landlord.auth())).body).toEqual({ ok: true });
    expect(Array.isArray((await api().get('/api/chat/threads').set(landlord.auth())).body)).toBe(true);
  });

  test('legacy dashboards keep their keys but now carry real numbers', async () => {
    const { landlord, tenant, propertyId } = await setup();
    await makeInvoice(landlord, tenant, propertyId, { dueDate: new Date(Date.now() - 86400000).toISOString() });
    const l = await api().get('/api/landlord/dashboard').set(landlord.auth());
    expect(l.body).toMatchObject({ ok: true, userId: landlord.id, stats: { properties: 1, overdueInvoices: 1 } });
    expect(l.body.recentInvoices).toHaveLength(1);
    const pl = await api().get('/api/properties/landlord/dashboard').set(landlord.auth());
    expect(pl.body.counts).toEqual({ properties: 1, tenants: 1 });
    const t = await api().get('/api/tenant/dashboard').set(tenant.auth());
    expect(t.body.ok).toBe(true);
    expect(t.body.stats.overdueInvoices).toBe(1);
    expect(t.body.properties).toHaveLength(1);
    expect(t.body.recentInvoices).toHaveLength(1);
  });

  test('legacy routes enforce the same authorization', async () => {
    const t = await actor('tenant');
    expect((await api().post('/api/properties').set(t.auth()).send({ title: 'x', address: 'y', rentAmount: 1 })).status).toBe(403);
    expect((await api().get('/api/payments/landlord').set(t.auth())).status).toBe(403);
    expect((await api().get('/api/payments/tenant')).status).toBe(401);
    expect((await api().get('/uploads/some-old-file.png')).status).toBe(404);
  });
});
