'use strict';
const env = require('../config/env');
const Property = require('../models/Property');
const Tenancy = require('../models/Tenancy');
const RentInvoice = require('../models/RentInvoice');
const invoiceService = require('../services/invoiceService');
const logger = require('../utils/logger');

/** Date parts "today" in the configured job timezone (see docs: timezone handling). */
function todayIn(tz, now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(now)
      .map((x) => [x.type, x.value])
  );
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    ym: `${p.year}-${p.month}`,
    iso: `${p.year}-${p.month}-${p.day}`,
  };
}

/**
 * Creates this month's invoice for every active tenancy of properties with autoGenerate on,
 * once the billing day has been reached (so a missed day is caught up on the next run).
 * Idempotent: the unique (tenant, property, billingMonth) index plus an explicit pre-check mean
 * running it twice, or on two instances, never creates duplicates.
 */
async function run({ now = new Date() } = {}) {
  const today = todayIn(env.JOB_TIMEZONE, now);
  const stats = { created: 0, skippedExisting: 0, errors: 0 };
  const cursor = Property.find({
    'rentSettings.autoGenerate': true,
    status: { $ne: 'inactive' },
    'rentSettings.billingDay': { $lte: today.day },
  }).cursor();
  for await (const property of cursor) {
    const tenancies = await Tenancy.find({ property: property._id, status: 'active' }).select('tenant').lean();
    for (const t of tenancies) {
      try {
        if (await RentInvoice.exists({ tenant: t.tenant, property: property._id, billingMonth: today.ym })) {
          stats.skippedExisting += 1;
          continue;
        }
        const due = new Date(Date.UTC(today.year, today.month - 1, today.day + property.rentSettings.dueDaysAfterBilling, 12));
        await invoiceService.create(
          { id: String(property.landlord), role: 'landlord', name: 'System' },
          { tenantId: String(t.tenant), propertyId: String(property._id), billingMonth: today.ym, dueDate: due },
          null,
          { generatedBy: 'job' }
        );
        stats.created += 1;
      } catch (err) {
        if (err.statusCode === 409)
          stats.skippedExisting += 1; // lost a race with another instance
        else {
          stats.errors += 1;
          logger.error('invoice generation failed', { property: String(property._id), message: err.message });
        }
      }
    }
  }
  if (stats.errors) throw new Error(`${stats.errors} invoice(s) failed to generate (created ${stats.created})`); // marks run failed -> retried
  return stats;
}

module.exports = { run, todayIn, runKey: (now = new Date()) => todayIn(env.JOB_TIMEZONE, now).iso };
