'use strict';
const asyncHandler = require('../utils/asyncHandler');
const R = require('../utils/ApiResponse');
const svc = require('../services/reportService');

const handler = (name) =>
  asyncHandler(async (req, res) => {
    const { format = 'json', ...query } = req.query;
    if (format === 'json') {
      const r = await svc.build(name, req.user, query);
      return R.ok(res, { title: r.title, summary: r.summary, rows: r.rows });
    }
    const f = await svc.exportReport(name, req.user, query, format);
    res.set({
      'Content-Type': f.mime,
      'Content-Disposition': `attachment; filename="${f.filename}"`,
      'Cache-Control': 'private, no-store',
    });
    return res.send(f.buffer);
  });

exports.rent = handler('rent');
exports.overdue = handler('overdue');
exports.occupancy = handler('occupancy');
exports.maintenance = handler('maintenance');
exports.payments = handler('payments');
exports.invoiceDocument = asyncHandler(async (req, res) => {
  const buf = await svc.invoiceDocument(req.user, req.params.id, req.query.type);
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${req.query.type}-${req.params.id}.pdf"`,
    'Cache-Control': 'private, no-store',
  });
  res.send(buf);
});
