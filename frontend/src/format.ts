import type { Booking } from './types';

/** Dates are plain YYYY-MM-DD strings in the salon's time zone, like the API uses. */

export function todayIn(timeZone: string): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const asDate = (day: string) => new Date(`${day}T12:00:00Z`);

export const weekdayOf = (day: string) => asDate(day).getUTCDay();

export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return asDate(day).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function paymentLabel(b: Pick<Booking, 'paymentMethod' | 'paymentStatus'>) {
  if (b.paymentStatus === 'PAID') return 'Paid online';
  if (b.paymentStatus === 'REFUNDED') return 'Refunded';
  return b.paymentMethod === 'ONLINE' ? 'Online, not paid yet' : 'Pay at shop';
}

export const kr = (amount: number) => `${amount.toLocaleString('da-DK')} kr`;

export function duration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
