import { describe, expect, test } from 'vitest';
import { normalizeApiError } from '../api/errors';
import { money, dateShort, monthLabel, initials, titleCase, daysUntil } from './format';
import { notificationLink } from './notificationLinks';
import { validateFiles, MAX_FILE } from './files';
import { mergeMessage } from '../context/SocketContext';
import { passwordRule } from '../components/forms';

describe('normalizeApiError', () => {
  const axiosErr = (status, data) => ({ response: { status, data } });
  test('maps field errors and codes', () => {
    const e = normalizeApiError(
      axiosErr(400, {
        message: 'Validation failed',
        errors: [
          { field: 'email', message: 'bad' },
          { field: 'email', message: 'dup' },
          { field: 'rentSettings.billingDay', message: 'max 28' },
        ],
      })
    );
    expect(e).toMatchObject({
      status: 400,
      message: 'Validation failed',
      fieldErrors: { email: 'bad', 'rentSettings.billingDay': 'max 28' },
    });
    expect(normalizeApiError(axiosErr(403, { message: 'x', code: 'PASSWORD_CHANGE_REQUIRED' })).code).toBe(
      'PASSWORD_CHANGE_REQUIRED'
    );
  });
  test('friendly messages for 429, 5xx and network failures; never leaks server internals', () => {
    expect(normalizeApiError(axiosErr(429, { message: 'x' })).message).toMatch(/Too many/);
    expect(normalizeApiError(axiosErr(500, { message: 'MongoServerError: secret stack' })).message).not.toMatch(/Mongo/);
    expect(normalizeApiError({ request: {}, message: 'Network Error' }).code).toBe('NETWORK');
    expect(normalizeApiError({ code: 'ECONNABORTED' }).code).toBe('TIMEOUT');
    expect(normalizeApiError(null).message).toBeTruthy();
  });
});

describe('formatters', () => {
  test('money, dates, labels', () => {
    expect(money(1450, 'USD')).toContain('1,450');
    expect(money(null)).toContain('0');
    expect(dateShort('2026-12-27T12:00:00Z')).toMatch(/Dec 2026/);
    expect(dateShort(null)).toBe('—');
    expect(monthLabel('2026-09')).toBe('Sep 2026');
    expect(initials('Olivia Owner')).toBe('OO');
    expect(titleCase('pending_verification')).toBe('Pending Verification');
    expect(daysUntil(new Date(Date.now() - 3 * 86400000))).toBe(-3);
  });
});

describe('notification deep links', () => {
  test('route to the right screen per entity and role', () => {
    expect(notificationLink({ relatedEntityType: 'RentInvoice', relatedEntity: 'i1' }, 'tenant')).toBe('/app/invoices/i1');
    expect(notificationLink({ relatedEntityType: 'MaintenanceRequest', relatedEntity: 'm1' }, 'landlord')).toBe(
      '/app/maintenance/m1'
    );
    expect(notificationLink({ relatedEntityType: 'Thread', relatedEntity: 't1' }, 'tenant')).toBe('/app/chat?thread=t1');
    expect(notificationLink({ relatedEntityType: 'Property', relatedEntity: 'p1' }, 'landlord')).toBe('/app/properties/p1');
    expect(notificationLink({ relatedEntityType: 'Property', relatedEntity: 'p1' }, 'tenant')).toBe('/app/properties'); // tenants have no detail page
    expect(notificationLink({ type: 'user_registered' }, 'admin')).toBe('/app/owner-requests');
  });
});

describe('file validation mirrors the backend', () => {
  const f = (name, type, size = 100) => ({ name, type, size });
  test('type, size and count limits', () => {
    const r = validateFiles([
      f('a.png', 'image/png'),
      f('b.exe', 'application/x-msdownload'),
      f('c.pdf', 'application/pdf'),
      f('big.jpg', 'image/jpeg', MAX_FILE + 1),
    ]);
    expect(r.accepted.map((x) => x.name)).toEqual(['a.png']);
    expect(r.errors).toHaveLength(3);
    expect(validateFiles([f('c.pdf', 'application/pdf')], { allowPdf: true }).accepted).toHaveLength(1);
    expect(validateFiles([f('1.png', 'image/png'), f('2.png', 'image/png')], { max: 1 }).accepted).toHaveLength(1);
  });
});

describe('password rule = backend rule', () => {
  test.each([
    ['short1', false],
    ['longenoughbutnodigits', false],
    ['12345678', false],
    ['Passw0rdOk', true],
    ['a'.repeat(73) + '1', false],
  ])('%s -> %s', (pw, valid) => {
    expect(passwordRule.safeParse(pw).success).toBe(valid);
  });
});

describe('mergeMessage (socket dedupe)', () => {
  const m = (id, extra = {}) => ({ _id: id, body: id, ...extra });
  test('ignores duplicates, replaces optimistic copies by clientMessageId, appends new', () => {
    const list = [m('a'), m('tmp-1', { clientMessageId: 'c1', status: 'sending' })];
    expect(mergeMessage(list, m('a'))).toHaveLength(2);
    const merged = mergeMessage(list, m('srv-1', { clientMessageId: 'c1' }));
    expect(merged.map((x) => x._id)).toEqual(['a', 'srv-1']);
    expect(merged[1].status).toBeUndefined();
    expect(mergeMessage(merged, m('b')).map((x) => x._id)).toEqual(['a', 'srv-1', 'b']);
    expect(mergeMessage(undefined, m('x'))).toBeUndefined();
  });
});
