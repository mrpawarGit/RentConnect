'use strict';
const env = require('../config/env');
const RentInvoice = require('../models/RentInvoice');
const MaintenanceRequest = require('../models/MaintenanceRequest');
const notifications = require('../services/notificationService');

const day = (d) => new Date(d).toISOString().slice(0, 10);

/** Rent due reminders + stale maintenance reminders. dedupeKey makes both idempotent. */
async function run({ now = new Date() } = {}) {
  const horizon = new Date(now.getTime() + env.REMINDER_DAYS_BEFORE_DUE * 86400000);
  const upcoming = await RentInvoice.find({ status: { $in: ['unpaid', 'delayed'] }, dueDate: { $gte: now, $lte: horizon } })
    .select('tenant landlord invoiceNumber dueDate')
    .limit(5000)
    .lean();
  let rentReminders = 0;
  for (const inv of upcoming) {
    const n = await notifications.create({
      recipient: inv.tenant,
      sender: inv.landlord,
      type: 'rent_due_reminder',
      title: 'Rent due soon',
      message: `Invoice ${inv.invoiceNumber} is due on ${day(inv.dueDate)}`,
      relatedEntity: inv._id,
      relatedEntityType: 'RentInvoice',
      dedupeKey: `due:${inv._id}:${day(inv.dueDate)}`, // a postponed due date legitimately earns a new reminder
    });
    if (n) rentReminders += 1;
  }
  const stale = await MaintenanceRequest.find({
    status: { $in: ['pending', 'reviewed'] },
    $or: [
      { urgency: { $in: ['high', 'emergency'] }, createdAt: { $lt: new Date(now - 86400000) } },
      { createdAt: { $lt: new Date(now - 3 * 86400000) } },
    ],
  })
    .select('landlord description urgency')
    .limit(2000)
    .lean();
  let maintenanceReminders = 0;
  const week = Math.floor(now.getTime() / (7 * 86400000));
  for (const m of stale) {
    const n = await notifications.create({
      recipient: m.landlord,
      type: 'maintenance_reminder',
      title: 'Maintenance request awaiting action',
      message: `${m.urgency} request: ${String(m.description).slice(0, 80)}`,
      relatedEntity: m._id,
      relatedEntityType: 'MaintenanceRequest',
      dedupeKey: `mreq:${m._id}:w${week}`, // at most one reminder per request per week
    });
    if (n) maintenanceReminders += 1;
  }
  return { rentReminders, maintenanceReminders };
}
module.exports = { run };
