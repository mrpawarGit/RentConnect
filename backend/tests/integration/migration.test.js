'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const db = require('../helpers/db');
const { migrate } = require('../../scripts/migrateLegacy');
const Tenancy = require('../../models/Tenancy');
const RentInvoice = require('../../models/RentInvoice');
const Payment = require('../../models/Payment');
const MaintenanceRequest = require('../../models/MaintenanceRequest');
const Property = require('../../models/Property');
const User = require('../../models/User');

beforeAll(db.connect);
afterAll(db.close);
beforeEach(db.clear);
const oid = () => new mongoose.Types.ObjectId();

test('upgrades legacy documents, moves public uploads into the private store, and is idempotent', async () => {
  const L = oid();
  const T = oid();
  const P = oid();
  const I = oid();
  const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'legacy-'));
  fs.writeFileSync(path.join(legacyDir, 'old-photo.png'), 'x');
  const now = new Date();
  await User.collection.insertOne({
    _id: T,
    name: 'Old Tenant',
    email: 'ot@test.com',
    password: '$2a$10$abcdefghijklmnopqrstuv',
    role: 'tenant',
    createdAt: now,
  });
  await Property.collection.insertOne({ _id: P, title: 'Old', address: 'A', rentAmount: 5, landlord: L, tenants: [T], createdAt: now });
  await RentInvoice.collection.insertOne({
    _id: I,
    tenant: T,
    landlord: L,
    property: P,
    amount: 5,
    periodStart: new Date('2024-03-01'),
    periodEnd: new Date('2024-03-31'),
    dueDate: new Date('2024-03-10'),
    status: 'paid',
    newDueDate: new Date('2024-03-20'),
  });
  await Payment.collection.insertOne({ invoice: I, tenant: T, amount: 5, paidAt: now });
  await MaintenanceRequest.collection.insertOne({
    tenant: T,
    property: P,
    category: 'plumbing',
    description: 'old req',
    status: 'pending',
    attachments: ['/uploads/old-photo.png'],
    timeline: [],
  });

  const first = await migrate({ log: () => {}, legacyUploadDirs: [legacyDir] });
  expect(first).toMatchObject({ users: 1, properties: 1, tenancies: 1, invoices: 1, payments: 1, maintenance: 1, filesMoved: 1 });

  const u = await User.findById(T);
  expect(u.status).toBe('active');
  expect((await Property.findById(P)).status).toBe('occupied');
  expect(await Tenancy.countDocuments({ property: P, tenant: T, status: 'active' })).toBe(1);
  const inv = await RentInvoice.findById(I);
  expect(inv.billingMonth).toBe('2024-03');
  expect(inv.invoiceNumber).toMatch(/^INV-202403-/);
  expect(inv.requestedDueDate.toISOString()).toBe('2024-03-20T00:00:00.000Z');
  const pay = await Payment.findOne({ invoice: I });
  expect(pay.status).toBe('verified');
  expect(String(pay.landlord)).toBe(String(L));
  const m = await MaintenanceRequest.findOne({});
  expect(String(m.landlord)).toBe(String(L));
  expect(m.attachments[0]).toBe('/api/v1/files/maintenance/old-photo.png');
  expect(fs.existsSync(path.join(__dirname, '../../uploads/maintenance/old-photo.png'))).toBe(true);
  expect(fs.existsSync(path.join(legacyDir, 'old-photo.png'))).toBe(false);

  const second = await migrate({ log: () => {}, legacyUploadDirs: [legacyDir] });
  expect(second).toMatchObject({ users: 0, properties: 0, tenancies: 0, invoices: 0, payments: 0, maintenance: 0, filesMoved: 0 });
  fs.unlinkSync(path.join(__dirname, '../../uploads/maintenance/old-photo.png'));
});
