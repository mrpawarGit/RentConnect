'use strict';
/**
 * One-off, idempotent upgrade of a database created by the ORIGINAL RentConnect backend.
 *   npm run migrate            (back up your database first: mongodump)
 * Safe to re-run: every step only touches documents that still lack the new fields.
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('../config/env');
const { dirFor, ensureUploadDirs } = require('../utils/fileUpload');
const { monthOf } = require('../services/invoiceService');

const User = require('../models/User');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const RentInvoice = require('../models/RentInvoice');
const Payment = require('../models/Payment');
const MaintenanceRequest = require('../models/MaintenanceRequest');

async function migrate({ log = console.log, legacyUploadDirs = [path.join(__dirname, '..', 'uploads')] } = {}) {
  const out = {};
  ensureUploadDirs();

  // 1. users: new account fields
  const u = await User.collection.updateMany(
    { status: { $exists: false } },
    { $set: { status: 'active', emailVerified: false, mustChangePassword: false, lastLoginAt: null, passwordChangedAt: null } }
  );
  out.users = u.modifiedCount;

  // 2. properties: status + tenancy history rows for current tenants
  let tenancies = 0;
  let props = 0;
  for await (const p of Property.collection.find({})) {
    const set = {};
    if (!p.status) set.status = (p.tenants || []).length ? 'occupied' : 'available';
    if (!p.propertyType) set.propertyType = 'apartment';
    if (!p.amenities) set.amenities = [];
    if (!p.images) set.images = [];
    if (!p.rentSettings) set.rentSettings = { autoGenerate: false, billingDay: 1, dueDaysAfterBilling: 7 };
    if (Object.keys(set).length) {
      await Property.collection.updateOne({ _id: p._id }, { $set: set });
      props += 1;
    }
    for (const tenant of p.tenants || []) {
      const r = await Tenancy.collection.updateOne(
        { property: p._id, tenant, status: 'active' },
        {
          $setOnInsert: {
            property: p._id,
            tenant,
            landlord: p.landlord,
            status: 'active',
            startDate: p.createdAt || new Date(),
            endDate: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
      if (r.upsertedCount) tenancies += 1;
    }
  }
  out.properties = props;
  out.tenancies = tenancies;

  // 3. invoices: billingMonth, invoiceNumber, renamed delay field
  let inv = 0;
  let skipped = 0;
  for await (const i of RentInvoice.collection.find({
    $or: [{ billingMonth: { $exists: false } }, { invoiceNumber: { $exists: false } }],
  })) {
    const month = i.billingMonth || monthOf(new Date(i.periodStart || i.dueDate));
    const set = {
      billingMonth: month,
      invoiceNumber: i.invoiceNumber || `INV-${month.replace('-', '')}-${String(i._id).slice(-6).toUpperCase()}`,
    };
    if (i.newDueDate && !i.requestedDueDate) set.requestedDueDate = i.newDueDate;
    try {
      await RentInvoice.collection.updateOne({ _id: i._id }, { $set: set });
      inv += 1;
    } catch (err) {
      if (err.code === 11000) {
        skipped += 1;
        log(`invoice ${i._id}: duplicate tenant/property/month, left without billingMonth`);
        await RentInvoice.collection.updateOne({ _id: i._id }, { $set: { invoiceNumber: set.invoiceNumber } }).catch(() => {});
      } else throw err;
    }
  }
  out.invoices = inv;
  out.invoicesSkipped = skipped;

  // 4. payments created by the old "tenant marks paid" flow were treated as paid: keep them verified
  const invMap = new Map();
  let pay = 0;
  for await (const p of Payment.collection.find({ status: { $exists: false } })) {
    if (!invMap.has(String(p.invoice))) invMap.set(String(p.invoice), await RentInvoice.collection.findOne({ _id: p.invoice }));
    const iv = invMap.get(String(p.invoice));
    await Payment.collection.updateOne(
      { _id: p._id },
      {
        $set: {
          status: 'verified',
          landlord: p.landlord || (iv && iv.landlord),
          verifiedAt: p.paidAt || p.createdAt || new Date(),
          method: 'manual',
          note: 'Migrated: recorded by the legacy self-service flow (not independently verified)',
        },
      }
    );
    pay += 1;
  }
  out.payments = pay;

  // 5. maintenance: landlord from property; move public legacy attachments into the private store
  let maint = 0;
  let moved = 0;
  for await (const m of MaintenanceRequest.collection.find({})) {
    const set = {};
    if (!m.landlord) {
      const prop = await Property.collection.findOne({ _id: m.property });
      if (prop) set.landlord = prop.landlord;
    }
    const atts = (m.attachments || []).map((a) => {
      const mm = /^\/?uploads\/([A-Za-z0-9._-]+)$/.exec(a);
      if (!mm) return a;
      for (const dir of legacyUploadDirs) {
        const src = path.join(dir, mm[1]);
        if (fs.existsSync(src)) {
          fs.renameSync(src, path.join(dirFor('maintenance'), mm[1]));
          moved += 1;
          break;
        }
      }
      return `/api/v1/files/maintenance/${mm[1]}`;
    });
    if (JSON.stringify(atts) !== JSON.stringify(m.attachments || [])) set.attachments = atts;
    if (Object.keys(set).length) {
      await MaintenanceRequest.collection.updateOne({ _id: m._id }, { $set: set });
      maint += 1;
    }
  }
  out.maintenance = maint;
  out.filesMoved = moved;

  // 6. make sure every new index exists
  await Promise.all(
    Object.values(mongoose.models).map((m) => m.syncIndexes().catch((e) => log(`index sync ${m.modelName}: ${e.message}`)))
  );
  log(`Migration complete: ${JSON.stringify(out)}`);
  return out;
}

async function main() {
  try {
    await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    await migrate();
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error(`Migration failed: ${err.message}`);
    process.exit(1);
  }
}
if (require.main === module) main();
module.exports = { migrate };
