'use strict';
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

/** columns: [{ key, header, format? }]  rows: plain objects */
const cell = (col, row) => {
  const v = row[col.key];
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return col.format ? col.format(v) : v;
};

// Neutralise spreadsheet formula injection (=, +, -, @ at the start of a text cell)
const safeText = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

function toCsv(columns, rows) {
  const esc = (v) => {
    const s = String(safeText(v));
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.header)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => esc(cell(c, r))).join(','));
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

async function toXlsx(title, columns, rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(title.slice(0, 31));
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: Math.max(14, c.header.length + 4) }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(Object.fromEntries(columns.map((c) => [c.key, safeText(cell(c, r))])));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function toPdf(title, columns, rows, summary = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(16).text(title);
    doc.fontSize(9).fillColor('#555').text(`Generated ${new Date().toISOString()}`).fillColor('#000').moveDown(0.5);
    for (const [k, v] of Object.entries(summary)) doc.text(`${k}: ${v}`);
    doc.moveDown();
    const width = (doc.page.width - 72) / columns.length;
    const drawRow = (vals, bold) => {
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      vals.forEach((v, i) => doc.text(String(v), 36 + i * width, y, { width: width - 4, height: 24, ellipsis: true }));
      doc.y = y + 26;
      if (doc.y > doc.page.height - 60) doc.addPage();
    };
    drawRow(
      columns.map((c) => c.header),
      true
    );
    for (const r of rows)
      drawRow(
        columns.map((c) => cell(c, r)),
        false
      );
    doc.end();
  });
}

const MIME = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

async function render(format, title, columns, rows, summary) {
  if (format === 'csv') return toCsv(columns, rows);
  if (format === 'xlsx') return toXlsx(title, columns, rows);
  return toPdf(title, columns, rows, summary);
}

/** Single-document PDF used for invoice and receipt downloads. */
function documentPdf(title, lines) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(20).text(title).moveDown();
    doc.fontSize(11);
    for (const [k, v] of lines)
      doc
        .font('Helvetica-Bold')
        .text(`${k}: `, { continued: true })
        .font('Helvetica')
        .text(String(v ?? '-'));
    doc.end();
  });
}

module.exports = { render, MIME, documentPdf, toCsv, safeText };
