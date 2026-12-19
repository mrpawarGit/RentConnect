'use strict';
const RentInvoice = require('../models/RentInvoice');
const notifications = require('../services/notificationService');

async function run({ now = new Date() } = {}) {
  let flagged = 0;
  const due = await RentInvoice.find({ status: 'unpaid', dueDate: { $lt: now } })
    .select('_id tenant landlord invoiceNumber')
    .limit(5000)
    .lean();
  for (const inv of due) {
    // conditional update: nothing changes if the invoice was paid/claimed in the meantime
    const r = await RentInvoice.updateOne({ _id: inv._id, status: 'unpaid' }, { $set: { status: 'overdue' } });
    if (!r.modifiedCount) continue;
    flagged += 1;
    await notifications.create({
      recipient: inv.tenant,
      sender: inv.landlord,
      type: 'rent_overdue',
      title: 'Rent overdue',
      message: `Invoice ${inv.invoiceNumber} is past its due date`,
      relatedEntity: inv._id,
      relatedEntityType: 'RentInvoice',
      dedupeKey: `overdue:t:${inv._id}`,
    });
    await notifications.create({
      recipient: inv.landlord,
      type: 'rent_overdue',
      title: 'Invoice overdue',
      message: `Invoice ${inv.invoiceNumber} is now overdue`,
      relatedEntity: inv._id,
      relatedEntityType: 'RentInvoice',
      dedupeKey: `overdue:l:${inv._id}`,
    });
  }
  return { flagged };
}
module.exports = { run };
