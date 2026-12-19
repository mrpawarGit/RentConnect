'use strict';
const db = require('../helpers/db');
const { api, actor, setup, makeInvoice, dueIn, adminActor } = require('../helpers/factory');
const Property = require('../../models/Property');
const Tenancy = require('../../models/Tenancy');
const AuditLog = require('../../models/AuditLog');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

describe('landlord: properties', () => {
  test('creates a property owned by the caller; client-supplied landlord/status are ignored', async () => {
    const l = await actor('landlord');
    const other = await actor('landlord');
    const res = await api()
      .post('/api/v1/properties')
      .set(l.auth())
      .send({ title: 'Villa', address: '2 Road', rentAmount: 900, landlord: other.id, status: 'occupied', tenants: [] });
    expect(res.status).toBe(201);
    expect(res.body.data.landlord._id).toBe(l.id);
    expect(res.body.data.status).toBe('available');
  });

  test('validation: missing fields and negative rent are rejected', async () => {
    const l = await actor('landlord');
    const res = await api().post('/api/v1/properties').set(l.auth()).send({ title: 'x', rentAmount: -5 });
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  test('tenant cannot create properties', async () => {
    const t = await actor('tenant');
    expect((await api().post('/api/v1/properties').set(t.auth()).send({ title: 'Villa', address: '2 Road', rentAmount: 900 })).status).toBe(
      403
    );
  });

  test("can update own property but NOT another landlord's (IDOR)", async () => {
    const a = await actor('landlord');
    const b = await actor('landlord');
    const p = (await api().post('/api/v1/properties').set(a.auth()).send({ title: 'A flat', address: '3 Lane', rentAmount: 500 })).body
      .data;
    expect((await api().patch(`/api/v1/properties/${p._id}`).set(a.auth()).send({ rentAmount: 650 })).body.data.rentAmount).toBe(650);
    const hijack = await api().patch(`/api/v1/properties/${p._id}`).set(b.auth()).send({ rentAmount: 1 });
    expect(hijack.status).toBe(404);
    expect((await Property.findById(p._id)).rentAmount).toBe(650);
    expect((await api().get(`/api/v1/properties/${p._id}`).set(b.auth())).status).toBe(404);
    expect((await api().delete(`/api/v1/properties/${p._id}`).set(b.auth())).status).toBe(404);
  });

  test('list is scoped, searchable and paginated', async () => {
    const a = await actor('landlord');
    const b = await actor('landlord');
    for (const t of ['Alpha', 'Beta', 'Gamma'])
      await api().post('/api/v1/properties').set(a.auth()).send({ title: t, address: 'X Street', rentAmount: 100 });
    await api().post('/api/v1/properties').set(b.auth()).send({ title: 'Zeta', address: 'Y', rentAmount: 100 });
    const all = await api().get('/api/v1/properties?limit=2').set(a.auth());
    expect(all.body.meta.total).toBe(3);
    expect(all.body.data).toHaveLength(2);
    expect((await api().get('/api/v1/properties?q=beta').set(a.auth())).body.data).toHaveLength(1);
    expect((await api().get('/api/v1/properties?q=zeta').set(a.auth())).body.data).toHaveLength(0);
  });
});

describe('landlord: tenant assignment', () => {
  test('adds an existing tenant by email, sets occupied, creates history, notifies', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const p = await Property.findById(propertyId);
    expect(p.status).toBe('occupied');
    expect(p.tenants.map(String)).toEqual([tenant.id]);
    expect(await Tenancy.countDocuments({ property: propertyId, status: 'active' })).toBe(1);
    const n = await api().get('/api/v1/notifications').set(tenant.auth());
    expect(n.body.data.map((x) => x.type)).toContain('property_assigned');
    expect(landlord).toBeTruthy();
  });

  test('cannot add a landlord or admin as a tenant', async () => {
    const l = await actor('landlord');
    const otherLandlord = await actor('landlord');
    const admin = await adminActor();
    const p = (await api().post('/api/v1/properties').set(l.auth()).send({ title: 'Tower', address: 'Addr 1', rentAmount: 5 })).body.data;
    expect((await api().post(`/api/v1/properties/${p._id}/tenants`).set(l.auth()).send({ email: otherLandlord.user.email })).status).toBe(
      422
    );
    expect((await api().post(`/api/v1/properties/${p._id}/tenants`).set(l.auth()).send({ email: admin.user.email })).status).toBe(422);
    expect((await Property.findById(p._id)).tenants).toHaveLength(0);
  });

  test('duplicate assignment and unknown email are rejected', async () => {
    const { landlord, tenant, propertyId } = await setup();
    expect(
      (await api().post(`/api/v1/properties/${propertyId}/tenants`).set(landlord.auth()).send({ email: tenant.user.email })).status
    ).toBe(409);
    expect(
      (await api().post(`/api/v1/properties/${propertyId}/tenants`).set(landlord.auth()).send({ email: 'nobody@test.com' })).status
    ).toBe(404);
  });

  test('another landlord cannot assign tenants to my property', async () => {
    const { propertyId } = await setup();
    const evil = await actor('landlord');
    const t2 = await actor('tenant');
    expect((await api().post(`/api/v1/properties/${propertyId}/tenants`).set(evil.auth()).send({ email: t2.user.email })).status).toBe(404);
  });

  test('removing a tenant ends the tenancy but keeps history and invoices', async () => {
    const { landlord, tenant, propertyId } = await setup();
    await makeInvoice(landlord, tenant, propertyId);
    const res = await api().delete(`/api/v1/properties/${propertyId}/tenants/${tenant.id}`).set(landlord.auth());
    expect(res.status).toBe(200);
    expect((await Property.findById(propertyId)).status).toBe('available');
    const t = await Tenancy.findOne({ property: propertyId });
    expect(t.status).toBe('ended');
    expect(t.endDate).toBeTruthy();
    const inv = await api().get('/api/v1/invoices').set(tenant.auth());
    expect(inv.body.data).toHaveLength(1); // financial history preserved
    // after removal the tenant can no longer open maintenance requests for it
    const m = await api()
      .post('/api/v1/maintenance')
      .set(tenant.auth())
      .send({ propertyId, category: 'plumbing', description: 'Leaking tap' });
    expect(m.status).toBe(403);
  });

  test('property with tenants or outstanding invoices cannot be deleted; with history it is archived, never lost', async () => {
    const { landlord, tenant, propertyId } = await setup();
    expect((await api().delete(`/api/v1/properties/${propertyId}`).set(landlord.auth())).status).toBe(409);
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    await api().delete(`/api/v1/properties/${propertyId}/tenants/${tenant.id}`).set(landlord.auth());
    expect((await api().delete(`/api/v1/properties/${propertyId}`).set(landlord.auth())).status).toBe(409); // unpaid invoice
    await api()
      .patch(`/api/v1/invoices/${inv._id}`)
      .set((await adminActor()).auth())
      .send({ status: 'paid', reason: 'settled offline' });
    const res = await api().delete(`/api/v1/properties/${propertyId}`).set(landlord.auth());
    expect(res.status).toBe(200);
    expect(res.body.data.archived).toBe(true);
    expect((await Property.findById(propertyId)).status).toBe('inactive');
  });

  test('brand-new empty property is hard-deleted', async () => {
    const l = await actor('landlord');
    const p = (await api().post('/api/v1/properties').set(l.auth()).send({ title: 'Tmp', address: 'Addr', rentAmount: 1 })).body.data;
    const res = await api().delete(`/api/v1/properties/${p._id}`).set(l.auth());
    expect(res.body.data.deleted).toBe(true);
    expect(await Property.findById(p._id)).toBeNull();
  });
});

describe('landlord: invoices', () => {
  test('creates an invoice for an assigned tenant (amount defaults to rent, number assigned, tenant notified)', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const res = await makeInvoice(landlord, tenant, propertyId);
    expect(res.status).toBe(201);
    expect(res.body.data.amount).toBe(1200);
    expect(res.body.data.invoiceNumber).toMatch(/^INV-203001-/);
    expect(res.body.data.status).toBe('unpaid');
    const n = await api().get('/api/v1/notifications').set(tenant.auth());
    expect(n.body.data.map((x) => x.type)).toContain('rent_invoice_created');
  });

  test('duplicate invoice for the same tenant/property/month is rejected', async () => {
    const { landlord, tenant, propertyId } = await setup();
    await makeInvoice(landlord, tenant, propertyId);
    expect((await makeInvoice(landlord, tenant, propertyId)).status).toBe(409);
    expect((await makeInvoice(landlord, tenant, propertyId, { billingMonth: '2030-02' })).status).toBe(201);
  });

  test("cannot invoice a tenant who is not assigned, or on someone else's property", async () => {
    const { landlord, propertyId } = await setup();
    const stranger = await actor('tenant');
    expect((await makeInvoice(landlord, stranger, propertyId)).status).toBe(422);
    const other = await actor('landlord');
    const { tenant } = await setup();
    expect((await makeInvoice(other, tenant, propertyId)).status).toBe(404);
  });

  test('legacy-style periodStart/periodEnd input still works', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const res = await api()
      .post('/api/v1/invoices')
      .set(landlord.auth())
      .send({
        tenantId: tenant.id,
        propertyId,
        amount: 300,
        periodStart: '2030-03-01',
        periodEnd: '2030-03-31',
        dueDate: dueIn(5),
      });
    expect(res.status).toBe(201);
    expect(res.body.data.billingMonth).toBe('2030-03');
  });

  test('landlord only sees invoices of their own properties', async () => {
    const s1 = await setup();
    const s2 = await setup();
    await makeInvoice(s1.landlord, s1.tenant, s1.propertyId);
    expect((await api().get('/api/v1/invoices').set(s2.landlord.auth())).body.data).toHaveLength(0);
    const id = (await api().get('/api/v1/invoices').set(s1.landlord.auth())).body.data[0]._id;
    expect((await api().get(`/api/v1/invoices/${id}`).set(s2.landlord.auth())).status).toBe(404);
  });

  test('admin corrections need a reason and are audited; landlords cannot set status', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    expect((await api().patch(`/api/v1/invoices/${inv._id}`).set(landlord.auth()).send({ status: 'paid' })).status).toBe(403);
    expect((await api().patch(`/api/v1/invoices/${inv._id}`).set(landlord.auth()).send({ amount: 1000 })).status).toBe(200);
    const admin = await adminActor();
    expect((await api().patch(`/api/v1/invoices/${inv._id}`).set(admin.auth()).send({ amount: 900 })).status).toBe(400);
    expect((await api().patch(`/api/v1/invoices/${inv._id}`).set(admin.auth()).send({ amount: 900, reason: 'typo' })).status).toBe(200);
    expect(await AuditLog.countDocuments({ action: 'invoice.corrected' })).toBe(1);
  });
});
