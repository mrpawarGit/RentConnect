import { format, formatDistanceToNowStrict, isValid, parseISO, differenceInCalendarDays } from 'date-fns';

const toDate = (d) => (d instanceof Date ? d : typeof d === 'string' ? parseISO(d) : new Date(d));

export function money(amount, currency = 'USD') {
  const n = Number(amount ?? 0);
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}
export function dateShort(d) {
  if (!d) return '—';
  const x = toDate(d);
  return isValid(x) ? format(x, 'd MMM yyyy') : '—';
}
export function dateTime(d) {
  if (!d) return '—';
  const x = toDate(d);
  return isValid(x) ? format(x, 'd MMM yyyy, h:mm a') : '—';
}
export function timeAgo(d) {
  if (!d) return '';
  const x = toDate(d);
  return isValid(x) ? `${formatDistanceToNowStrict(x)} ago` : '';
}
export function monthLabel(ym) {
  if (!ym) return '—';
  const x = parseISO(`${ym}-01`);
  return isValid(x) ? format(x, 'MMM yyyy') : ym;
}
/** days until due (negative = overdue) */
export const daysUntil = (d) => (d ? differenceInCalendarDays(toDate(d), new Date()) : null);
export const toInputDate = (d) => (d ? format(toDate(d), 'yyyy-MM-dd') : '');
export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('') || '?';
export const titleCase = (s = '') => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const currentMonth = () => format(new Date(), 'yyyy-MM');
export const compact = (n) =>
  new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n || 0));
