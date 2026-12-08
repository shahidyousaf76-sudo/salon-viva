import { getSettings, prisma } from '../db';
import { freeSlots, orderByLoad, Range } from '../lib/availability';
import { AppError } from '../lib/errors';
import { addDays, localToUtc, todayIn, utcToLocal, weekdayOf } from '../lib/time';

export interface Slot {
  /** Minutes after local midnight */
  start: number;
  /** Stylists free at this time, least busy first */
  stylistIds: string[];
}

export async function resolveServices(serviceIds: string[], opts: { includeInactive?: boolean } = {}) {
  const unique = [...new Set(serviceIds)];
  const services = await prisma.service.findMany({
    where: { id: { in: unique }, ...(opts.includeInactive ? {} : { active: true }) },
  });
  if (services.length !== unique.length) {
    throw new AppError(400, 'unknown_service', 'One or more of the chosen services is not available');
  }
  return unique.map((id) => services.find((s) => s.id === id)!);
}

export interface SlotQuery {
  day: string;
  serviceIds: string[];
  /** A stylist id, or "any" for no preference */
  stylistId: string;
  /** Leave this booking out when checking clashes (used when moving it) */
  ignoreBookingId?: string;
  /** Staff bookings skip the "max days ahead" rule */
  staff?: boolean;
  /** Staff bookings can skip the minimum notice rule */
  ignoreLeadTime?: boolean;
}

export async function getDaySlots(q: SlotQuery): Promise<{ slots: Slot[]; durationMin: number }> {
  const settings = await getSettings();
  const tz = settings.timezone;
  const services = await resolveServices(q.serviceIds, { includeInactive: q.staff });
  const durationMin = services.reduce((sum, s) => sum + s.durationMin, 0);
  const none = { slots: [], durationMin };

  const today = todayIn(tz);
  if (!q.staff && (q.day < today || q.day > addDays(today, settings.maxDaysAhead))) return none;

  let earliestStartMin: number | undefined;
  if (!(q.staff && q.ignoreLeadTime)) {
    const leadMin = q.staff ? 0 : settings.minLeadMin;
    const earliest = utcToLocal(new Date(Date.now() + leadMin * 60_000), tz);
    if (earliest.day > q.day) return none;
    if (earliest.day === q.day) earliestStartMin = earliest.minutes;
  }

  const weekday = weekdayOf(q.day);
  const opening = await prisma.openingHours.findUnique({ where: { weekday } });
  if (!opening) return none;

  const stylists = await prisma.stylist.findMany({
    where: {
      active: true,
      ...(q.stylistId !== 'any' ? { id: q.stylistId } : {}),
      AND: services.map((s) => ({ services: { some: { id: s.id } } })),
    },
    include: { workingHours: { where: { weekday } } },
    orderBy: { sortOrder: 'asc' },
  });
  if (q.stylistId !== 'any' && stylists.length === 0) {
    throw new AppError(400, 'stylist_unavailable', "This stylist doesn't offer all of the chosen services");
  }
  if (stylists.length === 0) return none;

  const dayStart = localToUtc(q.day, 0, tz);
  const dayEnd = localToUtc(addDays(q.day, 1), 0, tz);
  const ids = stylists.map((s) => s.id);

  const [bookings, timeOff] = await Promise.all([
    prisma.booking.findMany({
      where: {
        stylistId: { in: ids },
        status: 'CONFIRMED',
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
        ...(q.ignoreBookingId ? { id: { not: q.ignoreBookingId } } : {}),
      },
      select: { stylistId: true, startsAt: true, endsAt: true },
    }),
    prisma.timeOff.findMany({
      where: { stylistId: { in: ids }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
      select: { stylistId: true, startsAt: true, endsAt: true },
    }),
  ]);

  const toRange = (s: Date, e: Date): Range => [
    s <= dayStart ? 0 : utcToLocal(s, tz).minutes,
    e >= dayEnd ? 24 * 60 : utcToLocal(e, tz).minutes,
  ];

  const byStart = new Map<number, { id: string; load: number }[]>();
  for (const st of stylists) {
    const wh = st.workingHours[0];
    const mine = bookings.filter((b) => b.stylistId === st.id);
    const free = freeSlots({
      opening: [opening.openMin, opening.closeMin],
      working: wh ? [wh.startMin, wh.endMin] : null,
      bookings: mine.map((b) => toRange(b.startsAt, b.endsAt)),
      blocks: timeOff.filter((t) => t.stylistId === st.id).map((t) => toRange(t.startsAt, t.endsAt)),
      durationMin,
      intervalMin: settings.slotIntervalMin,
      bufferMin: settings.bufferMin,
      earliestStartMin,
    });
    for (const t of free) {
      const list = byStart.get(t) ?? [];
      list.push({ id: st.id, load: mine.length });
      byStart.set(t, list);
    }
  }

  const slots = [...byStart.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([start, candidates]) => ({ start, stylistIds: orderByLoad(candidates) }));
  return { slots, durationMin };
}
