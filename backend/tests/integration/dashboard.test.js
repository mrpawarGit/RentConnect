'use strict';
const db = require('../helpers/db');
const { api, actor, setup, makeInvoice, adminActor } = require('../helpers/factory');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

const month = new Date().toISOString().slice(0, 7);

async function seedWorld() {
  const s = await setup();
  const inv1 = (await makeInvoice(s.landlord, s.tenant, s.propertyId, { billingMonth: month, amount: 1000 })).body.data;
  const inv2 = (
    await makeInvoice(s.landlord, s.tenant, s.propertyId, { billingMonth: '2020-01', amount: 500, dueDate: '2020-01-10T00:00:00Z' })
  ).body.data;
  await api().post(`/api/v1/invoices/${inv1._id}/payment-claims`).set(s.tenant.auth()).send({ method: 'cash', transactionReference: 'A1' });
  await api().post(`/api/v1/invoices/${inv1._id}/verify-payment`).set(s.landlord.auth()).send({});
  await api()
    .post('/api/v1/maintenance')
    .set(s.tenant.auth())
    .send({ propertyId: s.propertyId, category: 'hvac', description: 'Heater broken' });
  return { ...s, inv1, inv2 };
}

describe('dashboards use real, scoped data', () => {
  test('landlord dashboard numbers match the database and exclude other landlords', async () => {
    const w = await seedWorld();
    await setup(); // a second landlord with their own data that must not leak
    const d = (await api().get('/api/v1/dashboard/landlord').set(w.landlord.auth())).body.data;
    expect(d.properties).toMatchObject({ total: 1, occupied: 1, vacant: 0 });
    expect(d.tenants.total).toBe(1);
    expect(d.rent.expectedThisMonth).toBe(1000);
    expect(d.rent.collectedThisMonth).toBe(1000);
    expect(d.rent.outstanding).toBe(500);
    expect(d.rent.overdueInvoices).toBe(1);
    expect(d.maintenance.pending).toBe(1);
    expect(d.recentInvoices).toHaveLength(2);
    expect(d.stats.properties).toBe(1); // legacy keys preserved
  });

  test('tenant dashboard counts ALL invoices (not just the latest five)', async () => {
    const s = await setup();
    for (let m = 1; m <= 8; m += 1) {
      await makeInvoice(s.landlord, s.tenant, s.propertyId, {
        billingMonth: `2020-${String(m).padStart(2, '0')}`,
        dueDate: `2020-${String(m).padStart(2, '0')}-15T00:00:00Z`,
      });
    }
    const d = (await api().get('/api/v1/dashboard/tenant').set(s.tenant.auth())).body.data;
    expect(d.rent.overdueInvoices).toBe(8);
    expect(d.rent.pendingInvoices).toBe(8);
    expect(d.rent.outstandingAmount).toBe(9600);
    expect(d.rent.nextDueDate).toBeTruthy();
  });

  test('tenant dashboard: payment history, unread messages, notifications', async () => {
    const w = await seedWorld();
    const th = await api().post('/api/v1/chat/threads').set(w.tenant.auth()).send({ otherUserId: w.landlord.id });
    await api().post(`/api/v1/chat/threads/${th.body.data._id}/messages`).set(w.landlord.auth()).send({ body: 'Welcome' });
    const d = (await api().get('/api/v1/dashboard/tenant').set(w.tenant.auth())).body.data;
    expect(d.rent.paidInvoices).toBe(1);
    expect(d.paymentHistory).toHaveLength(1);
    expect(d.unreadMessages).toBe(1);
    expect(d.notifications.unread).toBeGreaterThan(0);
    expect(d.maintenance.open).toBe(1);
  });

  test('admin dashboard aggregates the whole platform', async () => {
    await seedWorld();
    const admin = await adminActor();
    const d = (await api().get('/api/v1/dashboard/admin').set(admin.auth())).body.data;
    expect(d.users).toMatchObject({ total: 3, landlords: 1, tenants: 1, admins: 1, active: 3, suspended: 0 });
    expect(d.properties).toMatchObject({ total: 1, occupied: 1, vacant: 0 });
    expect(d.invoices).toMatchObject({ total: 2, paid: 1, overdue: 1 });
    expect(d.collections.totalCollected).toBe(1000);
    expect(d.maintenance.pending).toBe(1);
    expect(d.monthly.rent.find((r) => r.month === month).collected).toBe(1000);
    expect((await api().get('/api/v1/admin/dashboard').set(admin.auth())).status).toBe(200);
  });

  test('dashboards are role-restricted', async () => {
    const t = await actor('tenant');
    const l = await actor('landlord');
    expect((await api().get('/api/v1/dashboard/admin').set(t.auth())).status).toBe(403);
    expect((await api().get('/api/v1/dashboard/landlord').set(t.auth())).status).toBe(403);
    expect((await api().get('/api/v1/dashboard/tenant').set(l.auth())).status).toBe(403);
  });
});

describe('admin platform views and audit logs', () => {
  test('admin lists everything; others are refused', async () => {
    const w = await seedWorld();
    const admin = await adminActor();
    expect((await api().get('/api/v1/admin/properties').set(admin.auth())).body.meta.total).toBe(1);
    expect((await api().get('/api/v1/admin/invoices?status=paid').set(admin.auth())).body.meta.total).toBe(1);
    expect((await api().get('/api/v1/admin/payments').set(admin.auth())).body.meta.total).toBe(1);
    expect((await api().get('/api/v1/admin/maintenance').set(admin.auth())).body.meta.total).toBe(1);
    for (const path of ['properties', 'invoices', 'payments', 'maintenance', 'audit-logs', 'dashboard']) {
      expect((await api().get(`/api/v1/admin/${path}`).set(w.landlord.auth())).status).toBe(403);
    }
  });

  test('audit log lists admin and business actions, never secrets', async () => {
    await seedWorld();
    const admin = await adminActor();
    const t = await actor('tenant');
    await api().patch(`/api/v1/admin/users/${t.id}/status`).set(admin.auth()).send({ status: 'suspended' });
    const res = await api().get('/api/v1/admin/audit-logs?action=user.suspended').set(admin.auth());
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ actorRole: 'admin', entityType: 'User', action: 'user.suspended' });
    const all = await api().get('/api/v1/admin/audit-logs?limit=100').set(admin.auth());
    expect(all.body.data.map((a) => a.action)).toEqual(
      expect.arrayContaining(['payment.verified', 'invoice.created', 'tenancy.created', 'admin.login'])
    );
    expect(JSON.stringify(all.body)).not.toMatch(/tokenHash|"password"|refreshToken/);
  });

  test('admin can deactivate a property; landlord cannot use that endpoint', async () => {
    const w = await seedWorld();
    const admin = await adminActor();
    const res = await api().patch(`/api/v1/admin/properties/${w.propertyId}/status`).set(admin.auth()).send({ status: 'inactive' });
    expect(res.body.data.status).toBe('inactive');
    expect(
      (await api().patch(`/api/v1/admin/properties/${w.propertyId}/status`).set(w.landlord.auth()).send({ status: 'active' })).status
    ).toBe(403);
    expect(
      (
        await api()
          .post(`/api/v1/invoices`)
          .set(w.landlord.auth())
          .send({ tenantId: w.tenant.id, propertyId: w.propertyId, billingMonth: '2031-01', dueDate: '2031-01-10' })
      ).status
    ).toBe(422);
  });
});

describe('reports & exports', () => {
  test("rent report: JSON summary, scoped; landlords/tenants never see other people's money", async () => {
    const w = await seedWorld();
    const other = await setup();
    const r = (await api().get('/api/v1/reports/rent').set(w.landlord.auth())).body.data;
    expect(r.rows.reduce((a, x) => a + x.invoiced, 0)).toBe(1500);
    expect(r.summary['Total collected']).toBe('1000.00');
    expect((await api().get('/api/v1/reports/rent').set(other.landlord.auth())).body.data.rows).toHaveLength(0);
    expect((await api().get('/api/v1/reports/rent').set(w.tenant.auth())).body.data.rows.length).toBe(2);
    expect((await api().get('/api/v1/reports/rent').set(other.tenant.auth())).body.data.rows).toHaveLength(0);
    // a landlord passing ?landlord=<someone else> must be ignored
    expect((await api().get(`/api/v1/reports/rent?landlord=${other.landlord.id}`).set(w.landlord.auth())).body.data.rows).toHaveLength(2);
  });

  test('occupancy is closed to tenants; overdue/payments/maintenance reports work', async () => {
    const w = await seedWorld();
    expect((await api().get('/api/v1/reports/occupancy').set(w.tenant.auth())).status).toBe(403);
    expect((await api().get('/api/v1/reports/occupancy').set(w.landlord.auth())).body.data.summary.Occupied).toBe(1);
    expect((await api().get('/api/v1/reports/overdue').set(w.landlord.auth())).body.data.rows).toHaveLength(1);
    expect((await api().get('/api/v1/reports/payments').set(w.landlord.auth())).body.data.rows).toHaveLength(1);
    expect((await api().get('/api/v1/reports/maintenance').set(w.landlord.auth())).body.data.rows[0].count).toBe(1);
    const admin = await adminActor();
    expect((await api().get('/api/v1/reports/rent').set(admin.auth())).body.data.rows.length).toBe(2);
  });

  test.each([
    ['csv', /^text\/csv/],
    ['xlsx', /spreadsheetml/],
    ['pdf', /^application\/pdf/],
  ])('exports %s with correct headers and file signature', async (fmt, mime) => {
    const w = await seedWorld();
    const res = await api()
      .get(`/api/v1/reports/payments?format=${fmt}`)
      .set(w.landlord.auth())
      .buffer(true)
      .parse((r, cb) => {
        const c = [];
        r.on('data', (d) => c.push(d));
        r.on('end', () => cb(null, Buffer.concat(c)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(mime);
    expect(res.headers['content-disposition']).toContain(`payments-report.${fmt}`);
    if (fmt === 'pdf') expect(res.body.slice(0, 5).toString()).toBe('%PDF-');
    if (fmt === 'xlsx') expect(res.body.slice(0, 2).toString()).toBe('PK');
    if (fmt === 'csv') expect(res.body.toString()).toContain('Invoice');
  });

  test('CSV export neutralises formula injection', () => {
    const { toCsv } = require('../../services/exportService');
    const out = toCsv([{ key: 'n', header: 'Name' }], [{ n: '=HYPERLINK("http://evil")' }, { n: 'ok' }]).toString();
    expect(out).toContain("'=HYPERLINK");
  });

  test('invoice & receipt PDFs: parties only, receipt only after verification', async () => {
    const w = await seedWorld();
    const pdf = (t, id, type) =>
      api()
        .get(`/api/v1/invoices/${id}/document?type=${type}`)
        .set(t.auth())
        .buffer(true)
        .parse((r, cb) => {
          const c = [];
          r.on('data', (d) => c.push(d));
          r.on('end', () => cb(null, Buffer.concat(c)));
        });
    const ok = await pdf(w.tenant, w.inv1._id, 'invoice');
    expect(ok.status).toBe(200);
    expect(ok.body.slice(0, 5).toString()).toBe('%PDF-');
    expect((await pdf(w.tenant, w.inv1._id, 'receipt')).status).toBe(200);
    expect((await pdf(w.tenant, w.inv2._id, 'receipt')).status).toBe(404);
    expect((await pdf(await actor('tenant'), w.inv1._id, 'invoice')).status).toBe(404);
  });
});
