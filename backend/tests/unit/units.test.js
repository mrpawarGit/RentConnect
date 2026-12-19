'use strict';
const { toMs } = require('../../utils/duration');
const { parsePagination, escapeRegex } = require('../../utils/pagination');
const { can } = require('../../config/permissions');
const { sha256, randomToken } = require('../../utils/generateToken');
const { safeResolve, matchesMagic } = require('../../utils/fileUpload');
const logger = require('../../utils/logger');
const { todayIn } = require('../../jobs/invoiceGenerationJob');
const { validateProductionPassword } = require('../../seeders/adminSeeder');
const ApiError = require('../../utils/ApiError');
const fs = require('fs');
const os = require('os');
const path = require('path');

test('duration parsing', () => {
  expect(toMs('15m')).toBe(900000);
  expect(toMs('7d')).toBe(604800000);
  expect(() => toMs('soon')).toThrow();
});

test('pagination clamps limits and only sorts by whitelisted fields', () => {
  const p = parsePagination({ page: '3', limit: '1000', sort: '-hacker,-amount' }, { sortable: ['amount'] });
  expect(p).toMatchObject({ page: 3, limit: 100, skip: 200, sort: { amount: -1 } });
  expect(parsePagination({ sort: 'evil' }).sort).toEqual({ createdAt: -1 });
  expect(escapeRegex('a.*b(')).toBe('a\\.\\*b\\(');
});

test('permission matrix: tenants cannot verify payments, only admins manage users', () => {
  expect(can('tenant', 'payment:verify')).toBe(false);
  expect(can('tenant', 'payment:claim')).toBe(true);
  expect(can('landlord', 'user:manage')).toBe(false);
  expect(can('admin', 'user:manage')).toBe(true);
  expect(can('landlord', 'notification:own')).toBe(true);
  expect(can('landlord', 'nonsense')).toBe(false);
});

test('tokens: hashing is deterministic, tokens are random', () => {
  expect(sha256('a')).toBe(sha256('a'));
  expect(randomToken()).not.toBe(randomToken());
  expect(randomToken(32)).toHaveLength(64);
});

test('safeResolve blocks path traversal and odd names', () => {
  expect(safeResolve('maintenance', '../../etc/passwd')).toBeNull();
  expect(safeResolve('maintenance', '..%2Fx')).toBeNull();
  expect(safeResolve('maintenance', '.hidden')).toBeNull();
  expect(safeResolve('nope', 'a.png')).toBeNull();
  expect(safeResolve('maintenance', 'ok-file_1.png')).toMatch(/uploads[\\/]maintenance[\\/]ok-file_1\.png$/);
});

test('magic-byte check rejects spoofed content', () => {
  const f = path.join(os.tmpdir(), 'spoof.png');
  fs.writeFileSync(f, '<script>alert(1)</script>');
  expect(matchesMagic(f, 'image/png')).toBe(false);
  fs.writeFileSync(f, Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));
  expect(matchesMagic(f, 'image/png')).toBe(true);
  fs.unlinkSync(f);
});

test('logger redacts secrets in metadata', () => {
  const r = logger.redact({ password: 'p', nested: { refreshToken: 't', ok: 1 }, authorization: 'Bearer x', transactionReference: 'TX' });
  expect(JSON.stringify(r)).not.toMatch(/"p"|"t"|Bearer|TX/);
  expect(r.nested.ok).toBe(1);
});

test('timezone-aware billing day', () => {
  expect(todayIn('UTC', new Date('2031-03-31T23:30:00Z')).iso).toBe('2031-03-31');
  expect(todayIn('Asia/Kolkata', new Date('2031-03-31T23:30:00Z')).iso).toBe('2031-04-01');
});

test('production admin password policy', () => {
  expect(validateProductionPassword('123456')).toMatch(/weak/);
  expect(validateProductionPassword('Abcdefgh1234')).toMatch(/12 characters/);
  expect(validateProductionPassword('Tr0ub4dor&3xyz!')).toBeNull();
});

test('ApiError helpers', () => {
  expect(ApiError.notFound().statusCode).toBe(404);
  expect(ApiError.forbidden().isOperational).toBe(true);
});

describe('logger output (regression: formatter once dropped every line)', () => {
  const winston = require('winston');
  const { Writable } = require('stream');
  test('writes lines to a transport and redacts secrets in them', () => {
    process.env.LOG_IN_TESTS = 'true';
    jest.resetModules();
    process.env.NODE_ENV = 'production'; // JSON output
    const fresh = require('../../utils/logger');
    process.env.NODE_ENV = 'test';
    const lines = [];
    const sink = new Writable({
      write(chunk, _e, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });
    fresh.clear();
    fresh.add(new winston.transports.Stream({ stream: sink }));
    fresh.silent = false;
    fresh.info('user logged in', { password: 'hunter2', refreshToken: 'abc', nested: { authorization: 'Bearer zzz', ok: 1 }, route: '/x' });
    fresh.error('boom');
    expect(lines).toHaveLength(2);
    const first = JSON.parse(lines[0]);
    expect(first).toMatchObject({ level: 'info', message: 'user logged in', route: '/x' });
    expect(lines[0]).not.toMatch(/hunter2|abc|Bearer zzz/);
    expect(first.password).toBe('[REDACTED]');
    expect(first.nested.ok).toBe(1);
    delete process.env.LOG_IN_TESTS;
  });
});
