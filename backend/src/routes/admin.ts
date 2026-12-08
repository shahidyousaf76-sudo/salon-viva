import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { bookingInclude, getSettings, prisma } from '../db';
import { bookingDto } from '../dto';
import { AppError, notFound } from '../lib/errors';
import { normalizePhone } from '../lib/phone';
import { addDays, fromHm, localToUtc, toHm, utcToLocal, weekdayOf } from '../lib/time';
import { assertCanTouchStylist, requireAuth, requireOwner, stylistScope } from '../middleware/auth';
import {
  adminBookingsQuery,
  adminCreateBookingBody,
  adminUpdateBookingBody,
  categoryBody,
  clientUpdateBody,
  day,
  openingHoursBody,
  serviceBody,
  settingsBody,
  statsQuery,
  stylistBody,
  timeOffBody,
  workingHoursBody,
} from '../schemas';
import { cancelBooking, createBooking, moveBooking } from '../services/bookingService';

/** Staff dashboard endpoints. Every route needs a login; owner-only routes say so. */
export const adminRouter = Router();
adminRouter.use(requireAuth);
const r = adminRouter;

/* ================= Calendar & bookings ================= */

// Everything the day calendar needs in one call: /calendar?date=2026-11-12
r.get('/calendar', async (req, res) => {
  const date = day.parse(req.query.date);
  const s = await getSettings();
  const tz = s.timezone;
  const from = localToUtc(date, 0, tz);
  const to = localToUtc(addDays(date, 1), 0, tz);
  const scope = stylistScope(req);
  const weekday = weekdayOf(date);

  const [opening, stylists, bookings, timeOff] = await Promise.all([
    prisma.openingHours.findUnique({ where: { weekday } }),
    prisma.stylist.findMany({
      where: { active: true, ...(scope ? { id: scope } : {}) },
      orderBy: { sortOrder: 'asc' },
      include: { workingHours: { where: { weekday } } },
    }),
    prisma.booking.findMany({
      where: { startsAt: { gte: from, lt: to }, ...(scope ? { stylistId: scope } : {}) },
      include: bookingInclude,
      orderBy: { startsAt: 'asc' },
    }),
    prisma.timeOff.findMany({
      where: { startsAt: { lt: to }, endsAt: { gt: from }, ...(scope ? { stylistId: scope } : {}) },
    }),
  ]);

  const active = bookings.filter((b) => b.status !== 'CANCELLED');
  res.json({
    date,
    opening: opening ? { open: toHm(opening.openMin), close: toHm(opening.closeMin) } : null,
    stylists: stylists.map((st) => {
      const wh = st.workingHours[0];
      return { id: st.id, name: st.name, working: wh ? { start: toHm(wh.startMin), end: toHm(wh.endMin) } : null };
    }),
    bookings: bookings.map((b) => bookingDto(b, tz, { admin: true })),
    timeOff: timeOff.map((t) => ({
      id: t.id,
      stylistId: t.stylistId,
      reason: t.reason,
      start: t.startsAt <= from ? '00:00' : toHm(utcToLocal(t.startsAt, tz).minutes),
      end: t.endsAt >= to ? '24:00' : toHm(utcToLocal(t.endsAt, tz).minutes),
    })),
    summary: {
      appointments: active.length,
      cancelled: bookings.length - active.length,
      expectedRevenue: active
        .filter((b) => b.status !== 'NO_SHOW')
        .reduce((sum, b) => sum + b.services.reduce((a, x) => a + x.price, 0), 0),
    },
  });
});

r.get('/bookings', async (req, res) => {
  const q = adminBookingsQuery.parse(req.query);
  const s = await getSettings();
  const stylistId = stylistScope(req, q.stylistId);
  const bookings = await prisma.booking.findMany({
    where: {
      startsAt: { gte: localToUtc(q.from, 0, s.timezone), lt: localToUtc(addDays(q.to, 1), 0, s.timezone) },
      ...(stylistId ? { stylistId } : {}),
      ...(q.status ? { status: q.status } : {}),
    },
    include: bookingInclude,
    orderBy: { startsAt: 'asc' },
  });
  res.json({ bookings: bookings.map((b) => bookingDto(b, s.timezone, { admin: true })) });
});

r.get('/bookings/:id', async (req, res) => {
  const b = await prisma.booking.findUnique({ where: { id: req.params.id }, include: bookingInclude });
  if (!b) throw notFound('Booking');
  assertCanTouchStylist(req, b.stylistId);
  const s = await getSettings();
  res.json({ booking: bookingDto(b, s.timezone, { admin: true }) });
});

// Phone and walk-in bookings
r.post('/bookings', async (req, res) => {
  const body = adminCreateBookingBody.parse(req.body);
  assertCanTouchStylist(req, body.stylistId);
  const booking = await createBooking({
    serviceIds: body.serviceIds,
    stylistId: body.stylistId,
    day: body.date,
    time: body.time,
    clientId: body.clientId,
    client: body.client,
    notes: body.notes,
    source: body.source,
    privacyConsent: false,
    staff: true,
    ignoreLeadTime: body.ignoreLeadTime,
  });
  const s = await getSettings();
  res.status(201).json({ booking: bookingDto(booking, s.timezone, { admin: true }) });
});

// Change status, move, or edit notes
r.patch('/bookings/:id', async (req, res) => {
  const body = adminUpdateBookingBody.parse(req.body);
  const existing = await prisma.booking.findUnique({ where: { id: req.params.id } });
  if (!existing) throw notFound('Booking');
  assertCanTouchStylist(req, existing.stylistId);
  if (body.stylistId) assertCanTouchStylist(req, body.stylistId);

  if (body.date && body.time) {
    await moveBooking(existing.id, { day: body.date, time: body.time, stylistId: body.stylistId }, {
      staff: true,
      ignoreLeadTime: true,
      notifyClient: body.notifyClient,
    });
  }
  if (body.status === 'CANCELLED' && existing.status === 'CONFIRMED') {
    await cancelBooking(existing.id, { byClient: false, notifyClient: body.notifyClient });
  } else if (body.status && body.status !== existing.status) {
    await prisma.booking.update({ where: { id: existing.id }, data: { status: body.status } });
  }
  if (body.notes !== undefined) {
    await prisma.booking.update({ where: { id: existing.id }, data: { notes: body.notes } });
  }

  const [b, s] = await Promise.all([
    prisma.booking.findUniqueOrThrow({ where: { id: existing.id }, include: bookingInclude }),
    getSettings(),
  ]);
  res.json({ booking: bookingDto(b, s.timezone, { admin: true }) });
});

/* ================= Services & categories (owner) ================= */

r.get('/categories', async (_req, res) => {
  res.json({ categories: await prisma.serviceCategory.findMany({ orderBy: { sortOrder: 'asc' } }) });
});

r.post('/categories', requireOwner, async (req, res) => {
  res.status(201).json({ category: await prisma.serviceCategory.create({ data: categoryBody.parse(req.body) }) });
});

r.patch('/categories/:id', requireOwner, async (req, res) => {
  const data = categoryBody.partial().parse(req.body);
  res.json({ category: await prisma.serviceCategory.update({ where: { id: req.params.id }, data }) });
});

const serviceOut = (s: { stylists: { id: string }[] } & Record<string, unknown>) => {
  const { stylists, ...rest } = s;
  return { ...rest, stylistIds: stylists.map((x) => x.id) };
};

r.get('/services', async (_req, res) => {
  const services = await prisma.service.findMany({
    orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    include: { stylists: { select: { id: true } } },
  });
  res.json({ services: services.map(serviceOut) });
});

r.post('/services', requireOwner, async (req, res) => {
  const { stylistIds, ...data } = serviceBody.parse(req.body);
  const service = await prisma.service.create({
    data: { ...data, stylists: stylistIds ? { connect: stylistIds.map((id) => ({ id })) } : undefined },
    include: { stylists: { select: { id: true } } },
  });
  res.status(201).json({ service: serviceOut(service) });
});

r.patch('/services/:id', requireOwner, async (req, res) => {
  const { stylistIds, ...data } = serviceBody.partial().parse(req.body);
  const service = await prisma.service.update({
    where: { id: req.params.id },
    data: { ...data, stylists: stylistIds ? { set: stylistIds.map((id) => ({ id })) } : undefined },
    include: { stylists: { select: { id: true } } },
  });
  res.json({ service: serviceOut(service) });
});

// Services stay in old bookings, so "delete" hides them instead
r.delete('/services/:id', requireOwner, async (req, res) => {
  await prisma.service.update({ where: { id: req.params.id }, data: { active: false } });
  res.json({ ok: true });
});

/* ================= Team ================= */

r.get('/stylists', async (_req, res) => {
  const stylists = await prisma.stylist.findMany({
    orderBy: { sortOrder: 'asc' },
    include: { workingHours: true, services: { select: { id: true } }, user: { select: { email: true } } },
  });
  res.json({
    stylists: stylists.map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      bio: s.bio,
      photoUrl: s.photoUrl,
      active: s.active,
      sortOrder: s.sortOrder,
      loginEmail: s.user?.email ?? null,
      serviceIds: s.services.map((x) => x.id),
      workingHours: s.workingHours
        .sort((a, b) => a.weekday - b.weekday)
        .map((w) => ({ weekday: w.weekday, start: toHm(w.startMin), end: toHm(w.endMin) })),
    })),
  });
});

r.post('/stylists', requireOwner, async (req, res) => {
  res.status(201).json({ stylist: await prisma.stylist.create({ data: stylistBody.parse(req.body) }) });
});

// "active: false" removes someone from the team. Their history stays, their login is deleted.
r.patch('/stylists/:id', requireOwner, async (req, res) => {
  const data = stylistBody.partial().parse(req.body);
  if (data.active === false) {
    const upcoming = await prisma.booking.count({
      where: { stylistId: req.params.id, status: 'CONFIRMED', startsAt: { gte: new Date() } },
    });
    if (upcoming) {
      throw new AppError(
        409,
        'has_bookings',
        `${upcoming} upcoming appointment(s) are still booked with this stylist. Move or cancel them first.`,
      );
    }
    const [stylist] = await prisma.$transaction([
      prisma.stylist.update({ where: { id: req.params.id }, data }),
      prisma.user.deleteMany({ where: { stylistId: req.params.id } }),
    ]);
    res.json({ stylist });
    return;
  }
  res.json({ stylist: await prisma.stylist.update({ where: { id: req.params.id }, data }) });
});

// Replace a stylist's weekly hours: [{ weekday: 2, start: "09:00", end: "18:00" }, …]
r.put('/stylists/:id/working-hours', requireOwner, async (req, res) => {
  const rows = workingHoursBody.parse(req.body);
  for (const row of rows) {
    if (fromHm(row.end) <= fromHm(row.start)) {
      throw new AppError(400, 'invalid_hours', `End time must be after start time (weekday ${row.weekday})`);
    }
  }
  const stylistId = req.params.id;
  await prisma.$transaction([
    prisma.workingHours.deleteMany({ where: { stylistId } }),
    prisma.workingHours.createMany({
      data: rows.map((w) => ({ stylistId, weekday: w.weekday, startMin: fromHm(w.start), endMin: fromHm(w.end) })),
    }),
  ]);
  res.json({ ok: true });
});

r.put('/stylists/:id/services', requireOwner, async (req, res) => {
  const { serviceIds } = z.object({ serviceIds: z.array(z.string()) }).parse(req.body);
  await prisma.stylist.update({
    where: { id: req.params.id },
    data: { services: { set: serviceIds.map((id) => ({ id })) } },
  });
  res.json({ ok: true });
});

// Give a stylist their own login (they see only their own calendar)
r.post('/stylists/:id/login', requireOwner, async (req, res) => {
  const body = z
    .object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(10, 'Use at least 10 characters') })
    .parse(req.body);
  const user = await prisma.user.upsert({
    where: { stylistId: req.params.id },
    create: { email: body.email, passwordHash: await bcrypt.hash(body.password, 12), role: 'STYLIST', stylistId: req.params.id },
    update: { email: body.email, passwordHash: await bcrypt.hash(body.password, 12) },
  });
  res.status(201).json({ user: { id: user.id, email: user.email, role: user.role } });
});

/* ================= Time off ================= */

r.get('/time-off', async (req, res) => {
  const q = z.object({ from: day, to: day, stylistId: z.string().optional() }).parse(req.query);
  const s = await getSettings();
  const stylistId = stylistScope(req, q.stylistId);
  const list = await prisma.timeOff.findMany({
    where: {
      startsAt: { lt: localToUtc(addDays(q.to, 1), 0, s.timezone) },
      endsAt: { gt: localToUtc(q.from, 0, s.timezone) },
      ...(stylistId ? { stylistId } : {}),
    },
    orderBy: { startsAt: 'asc' },
  });
  res.json({ timeOff: list });
});

// One day ("date", "start", "end") or several days (add "endDate")
r.post('/time-off', async (req, res) => {
  const body = timeOffBody.parse(req.body);
  assertCanTouchStylist(req, body.stylistId);
  const s = await getSettings();
  const startsAt = localToUtc(body.date, fromHm(body.start), s.timezone);
  const endsAt = localToUtc(body.endDate ?? body.date, fromHm(body.end), s.timezone);
  if (endsAt <= startsAt) throw new AppError(400, 'invalid_range', 'The end must be after the start');

  const clashes = await prisma.booking.count({
    where: { stylistId: body.stylistId, status: 'CONFIRMED', startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
  });
  const timeOff = await prisma.timeOff.create({
    data: { stylistId: body.stylistId, startsAt, endsAt, reason: body.reason },
  });
  res.status(201).json({
    timeOff,
    warning: clashes ? `${clashes} existing appointment(s) fall in this time. Move or cancel them.` : null,
  });
});

r.delete('/time-off/:id', async (req, res) => {
  const t = await prisma.timeOff.findUnique({ where: { id: req.params.id } });
  if (!t) throw notFound('Time off');
  assertCanTouchStylist(req, t.stylistId);
  await prisma.timeOff.delete({ where: { id: t.id } });
  res.json({ ok: true });
});

/* ================= Clients ================= */

r.get('/clients', async (req, res) => {
  const q = z.object({ q: z.string().trim().default(''), take: z.coerce.number().int().min(1).max(200).default(50) }).parse(req.query);
  const digits = q.q.replace(/\D/g, '');
  const clients = await prisma.client.findMany({
    where: q.q
      ? {
          OR: [
            { name: { contains: q.q, mode: 'insensitive' } },
            ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
            { email: { contains: q.q, mode: 'insensitive' } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: 'desc' },
    take: q.take,
    include: {
      _count: { select: { bookings: { where: { status: 'COMPLETED' } } } },
      bookings: { where: { status: 'COMPLETED' }, orderBy: { startsAt: 'desc' }, take: 1, select: { startsAt: true } },
    },
  });
  res.json({
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      visits: c._count.bookings,
      lastVisit: c.bookings[0]?.startsAt.toISOString() ?? null,
    })),
  });
});

r.get('/clients/:id', async (req, res) => {
  const c = await prisma.client.findUnique({
    where: { id: req.params.id },
    include: { bookings: { include: bookingInclude, orderBy: { startsAt: 'desc' } } },
  });
  if (!c) throw notFound('Client');
  const s = await getSettings();
  const completed = c.bookings.filter((b) => b.status === 'COMPLETED');
  res.json({
    client: {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      notes: c.notes,
      marketingConsent: c.marketingConsent,
      createdAt: c.createdAt.toISOString(),
      visits: completed.length,
      totalSpent: completed.reduce((sum, b) => sum + b.services.reduce((a, x) => a + x.price, 0), 0),
      noShows: c.bookings.filter((b) => b.status === 'NO_SHOW').length,
    },
    bookings: c.bookings.map((b) => bookingDto(b, s.timezone, { admin: true })),
  });
});

r.patch('/clients/:id', async (req, res) => {
  const body = clientUpdateBody.parse(req.body);
  let phone: string | undefined;
  if (body.phone) {
    phone = normalizePhone(body.phone) ?? undefined;
    if (!phone) throw new AppError(400, 'invalid_phone', 'Enter a valid phone number');
  }
  const client = await prisma.client.update({ where: { id: req.params.id }, data: { ...body, phone } });
  res.json({ client });
});

// GDPR erasure: removes personal details but keeps the anonymous booking history for the accounts
r.delete('/clients/:id', requireOwner, async (req, res) => {
  const id = req.params.id;
  const { email, phone } = await prisma.client.findUniqueOrThrow({ where: { id } });
  const booked = await prisma.booking.findMany({ where: { clientId: id, accountId: { not: null } }, select: { account: true } });
  const accounts = booked.flatMap((b) => b.account ?? []);
  const emails = [...new Set([...accounts.flatMap((a) => a.email ?? []), ...(email ? [email.toLowerCase()] : [])])];
  const phones = [...new Set([...accounts.flatMap((a) => a.phone ?? []), phone])];
  const theirs = { OR: [{ email: { in: emails } }, { phone: { in: phones } }] };
  await prisma.$transaction([
    prisma.account.deleteMany({ where: theirs }),
    prisma.emailCode.deleteMany({ where: theirs }),
    prisma.booking.updateMany({ where: { clientId: id, status: 'CONFIRMED' }, data: { status: 'CANCELLED' } }),
    prisma.booking.updateMany({ where: { clientId: id }, data: { notes: '' } }),
    prisma.client.update({
      where: { id },
      data: {
        name: 'Deleted client',
        phone: `deleted-${id}`,
        email: null,
        notes: '',
        marketingConsent: false,
        privacyConsentAt: null,
      },
    }),
  ]);
  res.json({ ok: true });
});

/* ================= Stats (owner) ================= */

r.get('/stats', requireOwner, async (req, res) => {
  const q = statsQuery.parse(req.query);
  const s = await getSettings();
  const tz = s.timezone;
  const [bookings, stylists] = await Promise.all([
    prisma.booking.findMany({
      where: { startsAt: { gte: localToUtc(q.from, 0, tz), lt: localToUtc(addDays(q.to, 1), 0, tz) } },
      include: { services: true },
    }),
    prisma.stylist.findMany({ select: { id: true, name: true } }),
  ]);

  const price = (b: (typeof bookings)[number]) => b.services.reduce((a, x) => a + x.price, 0);
  const completed = bookings.filter((b) => b.status === 'COMPLETED');
  const noShows = bookings.filter((b) => b.status === 'NO_SHOW');
  const cancelled = bookings.filter((b) => b.status === 'CANCELLED');
  const revenue = completed.reduce((a, b) => a + price(b), 0);
  const attended = completed.length + noShows.length;

  const perDay = new Map<string, number>();
  for (let d = q.from; d <= q.to; d = addDays(d, 1)) perDay.set(d, 0);
  for (const b of bookings) {
    if (b.status === 'CANCELLED') continue;
    const d = utcToLocal(b.startsAt, tz).day;
    perDay.set(d, (perDay.get(d) ?? 0) + 1);
  }

  const services = new Map<string, { name: string; count: number; revenue: number }>();
  for (const b of completed) {
    for (const x of b.services) {
      const cur = services.get(x.serviceId) ?? { name: x.name, count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += x.price;
      services.set(x.serviceId, cur);
    }
  }

  res.json({
    from: q.from,
    to: q.to,
    revenue,
    completed: completed.length,
    averageTicket: completed.length ? Math.round(revenue / completed.length) : 0,
    noShows: noShows.length,
    noShowRate: attended ? noShows.length / attended : 0,
    cancelled: cancelled.length,
    lateCancellations: cancelled.filter((b) => b.lateCancel).length,
    onlineShare: bookings.length ? bookings.filter((b) => b.source === 'ONLINE').length / bookings.length : 0,
    perDay: [...perDay.entries()].map(([date, count]) => ({ date, count })),
    topServices: [...services.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
    revenueByStylist: stylists.map((st) => ({
      id: st.id,
      name: st.name,
      revenue: completed.filter((b) => b.stylistId === st.id).reduce((a, b) => a + price(b), 0),
    })),
  });
});

/* ================= Settings (owner) ================= */

r.get('/settings', async (_req, res) => {
  const [settings, hours] = await Promise.all([getSettings(), prisma.openingHours.findMany({ orderBy: { weekday: 'asc' } })]);
  res.json({
    settings,
    openingHours: hours.map((h) => ({ weekday: h.weekday, open: toHm(h.openMin), close: toHm(h.closeMin) })),
  });
});

r.put('/settings', requireOwner, async (req, res) => {
  const data = settingsBody.parse(req.body);
  res.json({ settings: await prisma.settings.update({ where: { id: 1 }, data }) });
});

// Replace opening hours. Days left out are closed.
r.put('/opening-hours', requireOwner, async (req, res) => {
  const rows = openingHoursBody.parse(req.body);
  for (const row of rows) {
    if (fromHm(row.close) <= fromHm(row.open)) {
      throw new AppError(400, 'invalid_hours', `Closing time must be after opening time (weekday ${row.weekday})`);
    }
  }
  await prisma.$transaction([
    prisma.openingHours.deleteMany({}),
    prisma.openingHours.createMany({
      data: rows.map((h) => ({ weekday: h.weekday, openMin: fromHm(h.open), closeMin: fromHm(h.close) })),
    }),
  ]);
  res.json({ ok: true });
});
