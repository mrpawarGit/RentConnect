'use strict';
const db = require('../helpers/db');
const { api, actor, setup, makeInvoice } = require('../helpers/factory');
const { runExclusive } = require('../../jobs/jobRunner');
const gen = require('../../jobs/invoiceGenerationJob');
const overdueJob = require('../../jobs/overdueInvoiceJob');
const reminders = require('../../jobs/notificationJob');
const cleanup = require('../../jobs/cleanupJob');
const RentInvoice = require('../../models/RentInvoice');
const Notification = require('../../models/Notification');
const JobRun = require('../../models/JobRun');
const RefreshToken = require('../../models/RefreshToken');
const PasswordResetToken = require('../../models/PasswordResetToken');
const Property = require('../../models/Property');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

describe('distributed job lock', () => {
  test('concurrent runs of the same job+key execute exactly once', async () => {
    let calls = 0;
    const res = await Promise.all(
      Array.from({ length: 5 }, () =>
        runExclusive('demo', 'k1', async () => {
          calls += 1;
          await new Promise((r) => setTimeout(r, 50));
          return { ok: 1 };
        })
      )
    );
    expect(calls).toBe(1);
    expect(res.filter((r) => r.skipped)).toHaveLength(4);
    expect((await JobRun.findOne({ job: 'demo' })).status).toBe('succeeded');
    expect(
      (
        await runExclusive('demo', 'k1', async () => {
          calls += 1;
        })
      ).skipped
    ).toBe(true);
    expect(calls).toBe(1);
  });

  test('failed runs are recorded and retried (bounded); succeeded runs never are', async () => {
    let n = 0;
    const flaky = async () => {
      n += 1;
      if (n < 3) throw new Error('boom');
      return { n };
    };
    expect((await runExclusive('flaky', 'd', flaky)).error).toBe('boom');
    expect((await JobRun.findOne({ job: 'flaky' })).status).toBe('failed');
    expect((await runExclusive('flaky', 'd', flaky)).error).toBe('boom');
    expect((await runExclusive('flaky', 'd', flaky)).result).toEqual({ n: 3 });
    expect((await runExclusive('flaky', 'd', flaky)).skipped).toBe(true);
    let m = 0;
    for (let i = 0; i < 6; i += 1)
      await runExclusive('dead', 'd', async () => {
        m += 1;
        throw new Error('x');
      });
    expect(m).toBe(3); // MAX_ATTEMPTS
  });

  test('a stale "running" lock from a crashed instance is taken over', async () => {
    await JobRun.create({ job: 'crash', runKey: 'd', status: 'running', startedAt: new Date(Date.now() - 3600000) });
    expect((await runExclusive('crash', 'd', async () => ({ done: true }))).result).toEqual({ done: true });
  });
});

describe('monthly invoice generation', () => {
  async function auto(over = {}) {
    const s = await setup();
    await api()
      .patch(`/api/v1/properties/${s.propertyId}`)
      .set(s.landlord.auth())
      .send({ rentSettings: { autoGenerate: true, billingDay: 1, dueDaysAfterBilling: 7, ...over } });
    return s;
  }
  const fixed = new Date('2031-03-05T10:00:00Z');

  test('creates one invoice per active tenant with the right month and due date', async () => {
    const s = await auto();
    const second = await actor('tenant');
    await api().post(`/api/v1/properties/${s.propertyId}/tenants`).set(s.landlord.auth()).send({ email: second.user.email });
    const r = await gen.run({ now: fixed });
    expect(r).toEqual({ created: 2, skippedExisting: 0, errors: 0 });
    const inv = await RentInvoice.find({}).lean();
    expect(inv.every((i) => i.billingMonth === '2031-03' && i.generatedBy === 'job' && i.amount === 1200)).toBe(true);
    expect(new Date(inv[0].dueDate).toISOString().slice(0, 10)).toBe('2031-03-12');
    expect((await api().get('/api/v1/notifications').set(s.tenant.auth())).body.data.map((n) => n.type)).toContain('rent_invoice_created');
  });

  test('running twice, or concurrently, never duplicates', async () => {
    await auto();
    await Promise.all([gen.run({ now: fixed }), gen.run({ now: fixed }), gen.run({ now: fixed })]);
    await gen.run({ now: fixed });
    expect(await RentInvoice.countDocuments({})).toBe(1);
  });

  test('respects billing day (catch-up after the day), manual invoices, disabled properties and ended tenancies', async () => {
    const s = await auto({ billingDay: 10 });
    expect((await gen.run({ now: fixed })).created).toBe(0); // day 5 < billing day 10
    expect((await gen.run({ now: new Date('2031-03-12T10:00:00Z') })).created).toBe(1); // caught up
    const s2 = await auto();
    await makeInvoice(s2.landlord, s2.tenant, s2.propertyId, { billingMonth: '2031-03' }); // landlord already invoiced manually
    const r = await gen.run({ now: new Date('2031-03-15T10:00:00Z') });
    expect(r.created).toBe(0);
    expect(r.skippedExisting).toBeGreaterThanOrEqual(1);
    await api().delete(`/api/v1/properties/${s.propertyId}/tenants/${s.tenant.id}`).set(s.landlord.auth());
    await Property.updateOne({ _id: s2.propertyId }, { status: 'inactive' });
    expect((await gen.run({ now: new Date('2031-04-15T10:00:00Z') })).created).toBe(0);
  });

  test('through the lock: a second scheduler tick for the same day is skipped', async () => {
    await auto();
    const key = gen.runKey(fixed);
    const a = await runExclusive('invoice-generation', key, () => gen.run({ now: fixed }));
    const b = await runExclusive('invoice-generation', key, () => gen.run({ now: fixed }));
    expect(a.result.created).toBe(1);
    expect(b.skipped).toBe(true);
  });
});

describe('overdue detection, reminders, cleanup', () => {
  test('overdue job flags only unpaid past-due invoices, notifies once, and is idempotent', async () => {
    const s = await setup();
    await RentInvoice.create({
      tenant: s.tenant.id,
      landlord: s.landlord.id,
      property: s.propertyId,
      billingMonth: '2020-01',
      amount: 5,
      periodStart: new Date(),
      periodEnd: new Date(),
      dueDate: new Date(Date.now() - 86400000),
      invoiceNumber: 'X1',
    });
    await RentInvoice.create({
      tenant: s.tenant.id,
      landlord: s.landlord.id,
      property: s.propertyId,
      billingMonth: '2020-02',
      amount: 5,
      periodStart: new Date(),
      periodEnd: new Date(),
      dueDate: new Date(Date.now() - 86400000),
      status: 'paid',
      invoiceNumber: 'X2',
    });
    await RentInvoice.create({
      tenant: s.tenant.id,
      landlord: s.landlord.id,
      property: s.propertyId,
      billingMonth: '2020-03',
      amount: 5,
      periodStart: new Date(),
      periodEnd: new Date(),
      dueDate: new Date(Date.now() + 86400000 * 5),
      invoiceNumber: 'X3',
    });
    expect((await overdueJob.run()).flagged).toBe(1);
    expect((await overdueJob.run()).flagged).toBe(0);
    expect(await RentInvoice.countDocuments({ status: 'overdue' })).toBe(1);
    expect(await RentInvoice.countDocuments({ status: 'paid' })).toBe(1);
    expect(await Notification.countDocuments({ type: 'rent_overdue' })).toBe(2); // tenant + landlord
  });

  test('due reminders and stale maintenance reminders are sent once per window', async () => {
    const s = await setup();
    await makeInvoice(s.landlord, s.tenant, s.propertyId, {
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString(),
      billingMonth: '2031-01',
    });
    await makeInvoice(s.landlord, s.tenant, s.propertyId, {
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      billingMonth: '2031-02',
    });
    const m = (
      await api()
        .post('/api/v1/maintenance')
        .set(s.tenant.auth())
        .send({ propertyId: s.propertyId, category: 'hvac', urgency: 'emergency', description: 'No heating at all' })
    ).body.data;
    await require('../../models/MaintenanceRequest').collection.updateOne(
      { _id: require('mongoose').Types.ObjectId.createFromHexString(m._id) },
      { $set: { createdAt: new Date(Date.now() - 2 * 86400000) } }
    );
    const first = await reminders.run();
    expect(first).toEqual({ rentReminders: 1, maintenanceReminders: 1 });
    expect(await reminders.run()).toEqual({ rentReminders: 0, maintenanceReminders: 0 });
  });

  test('cleanup removes expired tokens and old notifications, keeps live data', async () => {
    const t = await actor('tenant');
    const old = new Date(Date.now() - 200 * 86400000);
    await RefreshToken.create({ user: t.id, tokenHash: 'a', family: 'f', expiresAt: new Date(Date.now() - 1000) });
    await PasswordResetToken.create({ user: t.id, tokenHash: 'b', expiresAt: new Date(Date.now() - 1000) });
    await PasswordResetToken.create({ user: t.id, tokenHash: 'c', expiresAt: new Date(Date.now() + 100000) });
    await Notification.collection.insertOne({
      recipient: require('mongoose').Types.ObjectId.createFromHexString(t.id),
      type: 'new_message',
      title: 'o',
      message: 'o',
      isRead: true,
      createdAt: old,
    });
    await require('../../services/notificationService').create({ recipient: t.id, type: 'new_message', title: 'n', message: 'n' });
    const before = await RefreshToken.countDocuments({ user: t.id, revokedAt: null });
    const r = await cleanup.run();
    expect(r).toMatchObject({ refreshTokens: 1, resetTokens: 1, notifications: 1 });
    expect(await RefreshToken.countDocuments({ user: t.id, revokedAt: null })).toBe(before - 1);
    expect(await PasswordResetToken.countDocuments({})).toBe(1);
    expect(await Notification.countDocuments({ recipient: t.id })).toBe(1);
  });
});
