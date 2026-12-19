'use strict';
const path = require('path');
const fs = require('fs');
const db = require('../helpers/db');
const { api, actor, setup, makeInvoice, dueIn } = require('../helpers/factory');
const RentInvoice = require('../../models/RentInvoice');
const Payment = require('../../models/Payment');
const AuditLog = require('../../models/AuditLog');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);

const claim = (t, id, body = { method: 'bank_transfer', transactionReference: 'TXN123' }) =>
  api().post(`/api/v1/invoices/${id}/payment-claims`).set(t.auth()).send(body);

describe('tenant: property & invoice visibility', () => {
  test('sees assigned property with landlord contact but not other tenants', async () => {
    const { tenant, propertyId } = await setup();
    const other = await actor('tenant');
    const res = await api().get('/api/v1/tenants/properties').set(tenant.auth());
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].landlord.email).toBeTruthy();
    expect(res.body.data[0].tenants).toBeUndefined();
    expect((await api().get(`/api/v1/properties/${propertyId}`).set(other.auth())).status).toBe(404);
  });

  test("cannot read another tenant's invoice (IDOR) or list it", async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    const intruder = await actor('tenant');
    expect((await api().get(`/api/v1/invoices/${inv._id}`).set(intruder.auth())).status).toBe(404);
    expect((await api().get('/api/v1/invoices').set(intruder.auth())).body.data).toHaveLength(0);
    expect((await api().get(`/api/v1/invoices/${inv._id}`).set(tenant.auth())).status).toBe(200);
  });

  test('unpaid invoices past their due date are reported overdue', async () => {
    const { landlord, tenant, propertyId } = await setup();
    await makeInvoice(landlord, tenant, propertyId, { dueDate: new Date(Date.now() - 86400000).toISOString() });
    const res = await api().get('/api/v1/invoices').set(tenant.auth());
    expect(res.body.data[0].status).toBe('overdue');
  });
});

describe('tenant: payment claims (verification required)', () => {
  test('a claim is stored as pending and the invoice is NOT paid', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    const res = await claim(tenant, inv._id);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    const fresh = await RentInvoice.findById(inv._id);
    expect(fresh.status).toBe('pending_verification');
    expect(fresh.paidAt).toBeNull();
    const n = await api().get('/api/v1/notifications').set(landlord.auth());
    expect(n.body.data.map((x) => x.type)).toContain('payment_submitted');
  });

  test('tenant cannot mark paid / verify / inject status or amount', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    expect((await api().post(`/api/v1/invoices/${inv._id}/verify-payment`).set(tenant.auth()).send({})).status).toBe(403);
    expect((await api().patch(`/api/v1/invoices/${inv._id}`).set(tenant.auth()).send({ status: 'paid' })).status).toBe(403);
    // legacy "mark paid" route no longer pays
    const res = await claim(tenant, inv._id, {
      method: 'cash',
      transactionReference: 'R1',
      status: 'verified',
      amount: 1,
      verifiedBy: tenant.id,
    });
    expect(res.status).toBe(201);
    const p = await Payment.findById(res.body.data._id);
    expect(p.status).toBe('pending');
    expect(p.amount).toBe(1200); // taken from the invoice, not the client
    expect(p.verifiedBy).toBeUndefined();
    expect((await RentInvoice.findById(inv._id)).status).not.toBe('paid');
  });

  test('requires a reference or proof; second claim while pending is a 409', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    expect((await claim(tenant, inv._id, { method: 'cash' })).status).toBe(400);
    expect((await claim(tenant, inv._id)).status).toBe(201);
    expect((await claim(tenant, inv._id)).status).toBe(409);
  });

  test('another tenant cannot claim against my invoice', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    expect((await claim(await actor('tenant'), inv._id)).status).toBe(404);
  });

  test('landlord verifies: payment verified, invoice paid, receipt, notification, audit', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    await claim(tenant, inv._id);
    const res = await api().post(`/api/v1/invoices/${inv._id}/verify-payment`).set(landlord.auth()).send({});
    expect(res.status).toBe(200);
    expect(res.body.data.invoice.status).toBe('paid');
    expect(res.body.data.payment.status).toBe('verified');
    expect(res.body.data.payment.receipt.receiptNumber).toMatch(/^RCT-/);
    expect(res.body.data.payment.verifiedBy).toBe(landlord.id);
    expect((await api().get('/api/v1/notifications').set(tenant.auth())).body.data.map((n) => n.type)).toContain('payment_verified');
    expect(await AuditLog.countDocuments({ action: 'payment.verified' })).toBe(1);
    expect((await api().post(`/api/v1/invoices/${inv._id}/verify-payment`).set(landlord.auth()).send({})).status).toBe(409);
  });

  test('another landlord cannot verify; concurrent verifies settle exactly once', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    await claim(tenant, inv._id);
    const evil = await actor('landlord');
    expect((await api().post(`/api/v1/invoices/${inv._id}/verify-payment`).set(evil.auth()).send({})).status).toBe(404);
    const rs = await Promise.all(
      [1, 2, 3].map(() => api().post(`/api/v1/invoices/${inv._id}/verify-payment`).set(landlord.auth()).send({}))
    );
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await Payment.countDocuments({ invoice: inv._id, status: 'verified' })).toBe(1);
  });

  test('rejecting needs a reason, restores the invoice and lets the tenant resubmit', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    await claim(tenant, inv._id);
    expect((await api().post(`/api/v1/invoices/${inv._id}/reject-payment`).set(landlord.auth()).send({})).status).toBe(400);
    const res = await api().post(`/api/v1/invoices/${inv._id}/reject-payment`).set(landlord.auth()).send({ reason: 'Reference not found' });
    expect(res.status).toBe(200);
    expect(res.body.data.invoice.status).toBe('unpaid');
    expect(res.body.data.payment.rejectionReason).toBe('Reference not found');
    expect((await claim(tenant, inv._id, { method: 'cash', transactionReference: 'TXN999' })).status).toBe(201);
    expect((await api().get('/api/v1/payments').set(tenant.auth())).body.data).toHaveLength(2);
  });

  test('payment proof upload: stored privately, served only to the parties, validated by content', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const ok = await api()
      .post(`/api/v1/invoices/${inv._id}/payment-claims`)
      .set(tenant.auth())
      .field('method', 'upi')
      .attach('proof', png, { filename: '../../evil name.png', contentType: 'image/png' });
    expect(ok.status).toBe(201);
    const url = ok.body.data.proofAttachment;
    expect(url).toMatch(/^\/api\/v1\/files\/payment-proofs\/[A-Za-z0-9._-]+\.png$/);
    expect(url).not.toContain('evil');
    expect((await api().get(url)).status).toBe(401);
    expect((await api().get(url).set(tenant.auth())).status).toBe(200);
    expect((await api().get(url).set(landlord.auth())).status).toBe(200);
    expect(
      (
        await api()
          .get(url)
          .set((await actor('tenant')).auth())
      ).status
    ).toBe(404);
    expect(
      (
        await api()
          .get(url)
          .set((await actor('landlord')).auth())
      ).status
    ).toBe(404);
    // not reachable through the public static mount
    expect((await api().get(url.replace('/api/v1/files/', '/uploads/'))).status).toBe(404);
  });

  test('rejects executables, mismatched content and path traversal', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId, { billingMonth: '2030-05' })).body.data;
    const exe = await api()
      .post(`/api/v1/invoices/${inv._id}/payment-claims`)
      .set(tenant.auth())
      .field('method', 'cash')
      .attach('proof', Buffer.from('MZ\x90\x00'), { filename: 'a.exe', contentType: 'application/x-msdownload' });
    expect(exe.status).toBe(400);
    const fake = await api()
      .post(`/api/v1/invoices/${inv._id}/payment-claims`)
      .set(tenant.auth())
      .field('method', 'cash')
      .attach('proof', Buffer.from('<?php echo 1;'), { filename: 'a.png', contentType: 'image/png' });
    expect(fake.status).toBe(400);
    expect((await api().get('/api/v1/files/payment-proofs/..%2F..%2Fpackage.json').set(tenant.auth())).status).toBe(404);
    const dir = path.resolve(__dirname, '../../uploads/payment-proofs');
    const leftovers = fs.readdirSync(dir).filter((f) => f.endsWith('.png') && fs.statSync(path.join(dir, f)).size === 13);
    expect(leftovers).toHaveLength(0); // rejected uploads are removed from disk
    expect((await RentInvoice.findById(inv._id)).status).toBe('unpaid');
  });
});

describe('tenant: delay requests', () => {
  test('request -> landlord approves -> new due date, status restored, tenant notified', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    const newDue = dueIn(20);
    const r = await api()
      .post(`/api/v1/invoices/${inv._id}/delay-requests`)
      .set(tenant.auth())
      .send({ reason: 'Salary delayed', requestedDueDate: newDue });
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('delayed');
    expect((await api().post(`/api/v1/invoices/${inv._id}/delay-requests`).set(tenant.auth()).send({ reason: 'again again' })).status).toBe(
      409
    );
    expect((await api().post(`/api/v1/invoices/${inv._id}/approve-delay`).set(tenant.auth()).send({})).status).toBe(403);
    const ap = await api().post(`/api/v1/invoices/${inv._id}/approve-delay`).set(landlord.auth()).send({});
    expect(ap.status).toBe(200);
    expect(ap.body.data.status).toBe('unpaid');
    expect(new Date(ap.body.data.dueDate).toISOString()).toBe(newDue);
    expect(ap.body.data.delayDecision).toBe('approved');
    expect((await api().get('/api/v1/notifications').set(tenant.auth())).body.data.map((n) => n.type)).toContain('rent_delay_approved');
  });

  test('rejection keeps the due date', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    await api()
      .post(`/api/v1/invoices/${inv._id}/delay-requests`)
      .set(tenant.auth())
      .send({ reason: 'Need time', requestedDueDate: dueIn(30) });
    const rj = await api().post(`/api/v1/invoices/${inv._id}/reject-delay`).set(landlord.auth()).send({ note: 'No' });
    expect(rj.body.data.delayDecision).toBe('rejected');
    expect(rj.body.data.dueDate).toBe(inv.dueDate);
    expect(rj.body.data.status).toBe('unpaid');
  });

  test('deciding without a pending request is a 409; paid invoices cannot be delayed', async () => {
    const { landlord, tenant, propertyId } = await setup();
    const inv = (await makeInvoice(landlord, tenant, propertyId)).body.data;
    expect((await api().post(`/api/v1/invoices/${inv._id}/approve-delay`).set(landlord.auth()).send({})).status).toBe(409);
    await claim(tenant, inv._id);
    expect(
      (await api().post(`/api/v1/invoices/${inv._id}/delay-requests`).set(tenant.auth()).send({ reason: 'too late now' })).status
    ).toBe(409);
  });
});
