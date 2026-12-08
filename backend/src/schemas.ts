import { z } from 'zod';
import { DAY_RE, HM_RE } from './lib/time';

export const day = z.string().regex(DAY_RE, 'Use the format YYYY-MM-DD');
export const hm = z.string().regex(HM_RE, 'Use the format HH:MM');
export const id = z.string().min(1);

/** "a,b,c" or ["a","b"] → ["a","b","c"] */
export const idList = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean))
  .pipe(z.array(id).min(1, 'Choose at least one service').max(5, 'Choose at most 5 services'));

export const availabilityQuery = z.object({
  serviceIds: idList,
  stylistId: z.string().default('any'),
  date: day,
});

export const availabilityRangeQuery = z.object({
  serviceIds: idList,
  stylistId: z.string().default('any'),
  from: day,
  days: z.coerce.number().int().min(1).max(31).default(14),
});

export const clientInput = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  phone: z.string().trim().min(8, 'Enter a phone number').max(30),
  email: z.string().trim().email('Enter a valid email').max(200).optional().or(z.literal('').transform(() => undefined)),
  marketingConsent: z.boolean().default(false),
});

export const createBookingBody = z.object({
  serviceIds: idList,
  stylistId: z.string().default('any'),
  date: day,
  time: hm,
  client: clientInput,
  notes: z.string().trim().max(1000).default(''),
  paymentMethod: z.enum(['IN_SHOP', 'ONLINE']).default('IN_SHOP'),
  privacyConsent: z.literal(true, { errorMap: () => ({ message: 'Please accept the privacy notice' }) }),
});

export const rescheduleBody = z.object({
  date: day,
  time: hm,
  stylistId: z.string().optional(),
});

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

/* ---------- admin ---------- */

export const adminBookingsQuery = z.object({
  from: day,
  to: day,
  stylistId: z.string().optional(),
  status: z.enum(['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
});

export const adminCreateBookingBody = z.object({
  serviceIds: idList,
  stylistId: z.string().min(1),
  date: day,
  time: hm,
  clientId: z.string().optional(),
  client: clientInput.optional(),
  notes: z.string().trim().max(1000).default(''),
  source: z.enum(['PHONE', 'WALK_IN', 'ONLINE']).default('PHONE'),
  /** Staff may book outside the normal online rules, e.g. less than 2 hours ahead */
  ignoreLeadTime: z.boolean().default(true),
}).refine((b) => b.clientId || b.client, { message: 'Choose an existing client or enter a new one', path: ['client'] });

export const adminUpdateBookingBody = z.object({
  status: z.enum(['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
  date: day.optional(),
  time: hm.optional(),
  stylistId: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
  notifyClient: z.boolean().default(true),
}).refine((b) => !b.date === !b.time, { message: 'Send both date and time to move a booking', path: ['time'] });

export const serviceBody = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).default(''),
  categoryId: id,
  durationMin: z.number().int().min(5).max(600),
  price: z.number().int().min(0).max(100000),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  stylistIds: z.array(id).optional(),
});

export const categoryBody = z.object({
  name: z.string().trim().min(2).max(60),
  sortOrder: z.number().int().default(0),
});

export const stylistBody = z.object({
  name: z.string().trim().min(2).max(60),
  title: z.string().trim().max(60).default(''),
  bio: z.string().trim().max(500).default(''),
  photoUrl: z.string().url().nullable().optional(),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const workingHoursBody = z.array(
  z.object({ weekday: z.number().int().min(0).max(6), start: hm, end: hm }),
).max(7);

export const timeOffBody = z.object({
  stylistId: id,
  date: day,
  start: hm,
  end: hm,
  endDate: day.optional(),
  reason: z.string().trim().max(100).default('Time off'),
});

export const clientUpdateBody = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(8).max(30).optional(),
  email: z.string().trim().email().nullable().optional(),
  notes: z.string().max(2000).optional(),
  marketingConsent: z.boolean().optional(),
});

export const settingsBody = z.object({
  salonName: z.string().trim().min(2).max(80),
  address: z.string().trim().max(200),
  phone: z.string().trim().max(30),
  email: z.string().trim().max(200),
  timezone: z.string().refine((tz) => {
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
  }, 'Unknown time zone'),
  slotIntervalMin: z.number().int().min(5).max(60),
  bufferMin: z.number().int().min(0).max(60),
  minLeadMin: z.number().int().min(0).max(7 * 24 * 60),
  maxDaysAhead: z.number().int().min(1).max(365),
  freeCancelHours: z.number().int().min(0).max(14 * 24),
}).partial();

export const openingHoursBody = z.array(
  z.object({ weekday: z.number().int().min(0).max(6), open: hm, close: hm }),
).max(7);

export const statsQuery = z.object({ from: day, to: day });
