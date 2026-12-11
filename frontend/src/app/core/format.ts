import { Course, CourseSession } from './models';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdWhole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** 149500 -> "$1,495", 149550 -> "$1,495.50", null -> "Contact us". */
export function formatPrice(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'Contact us';
  if (cents === 0) return 'Free';
  return cents % 100 === 0 ? usdWhole.format(cents / 100) : usd.format(cents / 100);
}

/** The price that applies to a session: its own, or the course's. */
export function sessionPrice(course: Course, session: CourseSession): number | null {
  return session.price_cents ?? course.price_cents;
}

/** Lowest price across the course and its sessions, for "From $X" labels. */
export function lowestPrice(course: Course): number | null {
  const prices = [course.price_cents, ...course.sessions.map((s) => s.price_cents)].filter(
    (p): p is number => p !== null && p !== undefined,
  );
  return prices.length ? Math.min(...prices) : null;
}

function parse(d: string): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day); // local date, no timezone shift
}

const md = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const mdy = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const dOnly = new Intl.DateTimeFormat('en-US', { day: 'numeric' });

/** "Jan 12, 2027", "Jan 12–14, 2027", "Jan 30 – Feb 2, 2027", "Dec 30, 2026 – Jan 2, 2027". */
export function formatDateRange(start: string, end: string | null): string {
  const a = parse(start);
  if (!end || end === start) return mdy.format(a);
  const b = parse(end);
  if (a.getFullYear() !== b.getFullYear()) return `${mdy.format(a)} – ${mdy.format(b)}`;
  if (a.getMonth() !== b.getMonth()) return `${md.format(a)} – ${mdy.format(b)}`;
  return `${md.format(a)}–${dOnly.format(b)}, ${b.getFullYear()}`;
}

/** Dollars typed by an admin ("1,495" or "$1495.50") -> cents, '' -> null, bad input -> NaN. */
export function dollarsToCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const clean = String(input).replace(/[$,\s]/g, '');
  if (clean === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return NaN;
  return Math.round(parseFloat(clean) * 100);
}

/** cents -> "1495" or "1495.50" for an input box. */
export function centsToDollars(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
