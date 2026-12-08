/**
 * Time-zone helpers built on Intl, so no date library is needed.
 * A "day" is a local calendar date string "YYYY-MM-DD" in the salon's time zone.
 * "Minutes" are minutes after local midnight (540 = 09:00).
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    });
    formatters.set(tz, f);
  }
  return f;
}

export function zonedParts(date: Date, tz: string) {
  const p: Record<string, string> = {};
  for (const part of formatter(tz).formatToParts(date)) p[part.type] = part.value;
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
    weekday: WEEKDAYS.indexOf(p.weekday),
  };
}

function offsetMs(date: Date, tz: string): number {
  const z = zonedParts(date, tz);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseDay(day: string): [number, number, number] {
  if (!DAY_RE.test(day)) throw new Error(`Invalid day "${day}", expected YYYY-MM-DD`);
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

export function formatDay(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Local day + minutes in `tz` → UTC instant */
export function localToUtc(day: string, minutes: number, tz: string): Date {
  const [y, m, d] = parseDay(day);
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  let t = naive - offsetMs(new Date(naive), tz);
  const second = offsetMs(new Date(t), tz); // correct around DST changes
  if (naive - second !== t) t = naive - second;
  return new Date(t);
}

/** UTC instant → local day, minutes and weekday in `tz` */
export function utcToLocal(date: Date, tz: string) {
  const z = zonedParts(date, tz);
  return { day: formatDay(z.year, z.month, z.day), minutes: z.hour * 60 + z.minute, weekday: z.weekday };
}

export function todayIn(tz: string): string {
  return utcToLocal(new Date(), tz).day;
}

export function weekdayOf(day: string): number {
  const [y, m, d] = parseDay(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = parseDay(day);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return formatDay(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** 540 → "09:00" */
export function toHm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "09:00" → 540 */
export function fromHm(hm: string): number {
  if (!HM_RE.test(hm)) throw new Error(`Invalid time "${hm}", expected HH:MM`);
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
}

export function formatForPeople(date: Date, tz: string): string {
  return date.toLocaleString('en-GB', {
    timeZone: tz,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}
