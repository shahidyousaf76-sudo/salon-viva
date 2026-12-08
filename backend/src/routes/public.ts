import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { bookingInclude, getSettings, prisma } from '../db';
import { bookingDto } from '../dto';
import { AppError, notFound } from '../lib/errors';
import { addDays, toHm } from '../lib/time';
import { requireCustomer } from '../services/accountService';
import { availabilityQuery, availabilityRangeQuery, createBookingBody, idList, rescheduleBody } from '../schemas';
import { getDaySlots } from '../services/availabilityService';
import { cancelBooking, canClientChange, createBooking, moveBooking } from '../services/bookingService';
import { assertOnlinePaymentEnabled, onlinePaymentEnabled, startCheckout, syncPayment } from '../services/paymentService';

/** Endpoints the booking website and app use. No login needed. */
export function publicRouter(limiter: RequestHandler): Router {
  const r = Router();
  // Generic so routes behind the limiter keep typed :params
  const bookingLimiter = <P>(req: Request<P>, res: Response, next: NextFunction) =>
    limiter(req as unknown as Request, res, next);

  // Salon info and opening hours
  r.get('/salon', async (_req, res) => {
    const s = await getSettings();
    const hours = await prisma.openingHours.findMany();
    res.json({
      name: s.salonName,
      address: s.address,
      phone: s.phone,
      email: s.email,
      timezone: s.timezone,
      currency: s.currency,
      freeCancelHours: s.freeCancelHours,
      maxDaysAhead: s.maxDaysAhead,
      onlinePayment: onlinePaymentEnabled,
      openingHours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
        const h = hours.find((x) => x.weekday === weekday);
        return { weekday, open: h ? toHm(h.openMin) : null, close: h ? toHm(h.closeMin) : null };
      }),
    });
  });

  // Price list grouped by category
  r.get('/services', async (_req, res) => {
    const categories = await prisma.serviceCategory.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        services: {
          where: { active: true },
          orderBy: { sortOrder: 'asc' },
          include: { stylists: { where: { active: true }, select: { id: true } } },
        },
      },
    });
    res.json({
      categories: categories
        .filter((c) => c.services.length > 0)
        .map((c) => ({
          id: c.id,
          name: c.name,
          services: c.services.map((s) => ({
            id: s.id,
            name: s.name,
            description: s.description,
            durationMin: s.durationMin,
            price: s.price,
            stylistIds: s.stylists.map((x) => x.id),
          })),
        })),
    });
  });

  // Stylists, optionally only those who offer all of ?serviceIds=a,b
  r.get('/stylists', async (req, res) => {
    const serviceIds = req.query.serviceIds ? idList.parse(req.query.serviceIds) : [];
    const stylists = await prisma.stylist.findMany({
      where: { active: true, AND: serviceIds.map((id) => ({ services: { some: { id } } })) },
      orderBy: { sortOrder: 'asc' },
      include: { workingHours: true, services: { where: { active: true }, select: { id: true } } },
    });
    res.json({
      stylists: stylists.map((s) => ({
        id: s.id,
        name: s.name,
        title: s.title,
        bio: s.bio,
        photoUrl: s.photoUrl,
        workingDays: s.workingHours.map((w) => w.weekday).sort(),
        serviceIds: s.services.map((x) => x.id),
      })),
    });
  });

  // Free times on one day: /availability?serviceIds=a,b&stylistId=any&date=2026-11-12
  r.get('/availability', async (req, res) => {
    const q = availabilityQuery.parse(req.query);
    const { slots, durationMin } = await getDaySlots({ day: q.date, serviceIds: q.serviceIds, stylistId: q.stylistId });
    res.json({
      date: q.date,
      durationMin,
      slots: slots.map((s) => ({ time: toHm(s.start), stylistIds: s.stylistIds })),
    });
  });

  // Which days have free times (for the date strip): /availability/days?serviceIds=a&from=2026-11-10&days=14
  r.get('/availability/days', async (req, res) => {
    const q = availabilityRangeQuery.parse(req.query);
    const days = [];
    for (let i = 0; i < q.days; i++) {
      const date = addDays(q.from, i);
      const { slots } = await getDaySlots({ day: date, serviceIds: q.serviceIds, stylistId: q.stylistId });
      days.push({ date, freeSlots: slots.length });
    }
    res.json({ days });
  });

  // Make a booking
  r.post('/bookings', bookingLimiter, async (req, res) => {
    const account = await requireCustomer(req);
    const body = createBookingBody.parse(req.body);
    if (body.paymentMethod === 'ONLINE') assertOnlinePaymentEnabled();
    const booking = await createBooking({
      serviceIds: body.serviceIds,
      stylistId: body.stylistId,
      day: body.date,
      time: body.time,
      // Only what they proved they own: their email, or their phone number
      client: { ...body.client, phone: account.phone ?? body.client.phone, email: account.email ?? undefined },
      accountId: account.id,
      notes: body.notes,
      paymentMethod: body.paymentMethod,
      source: 'ONLINE',
      privacyConsent: body.privacyConsent,
      staff: false,
    });
    const s = await getSettings();
    res.status(201).json({ booking: bookingDto(booking, s.timezone, { admin: false }), manageToken: booking.manageToken });
  });

  // "Manage my booking" link from the confirmation SMS/email
  const byToken = async (token: string) => {
    const booking = await prisma.booking.findUnique({ where: { manageToken: token }, include: bookingInclude });
    if (!booking) throw notFound('Booking');
    return booking;
  };

  r.get('/bookings/:token', async (req, res) => {
    const [booking, s] = await Promise.all([byToken(req.params.token), getSettings()]);
    res.json({
      booking: bookingDto(booking, s.timezone, { admin: false }),
      canChangeOnline: canClientChange(booking, s.freeCancelHours),
      freeCancelHours: s.freeCancelHours,
    });
  });

  // Opens the Stripe payment page. The booking stands even if the client never pays there.
  r.post('/bookings/:token/checkout', bookingLimiter, async (req, res) => {
    res.json({ url: await startCheckout(await byToken(req.params.token)) });
  });

  // Called when the client returns from the payment page
  r.post('/bookings/:token/payment', async (req, res) => {
    const [booking, s] = [await syncPayment(await byToken(req.params.token)), await getSettings()];
    res.json({ booking: bookingDto(booking, s.timezone, { admin: false }) });
  });

  r.patch('/bookings/:token', bookingLimiter, async (req, res) => {
    const body = rescheduleBody.parse(req.body);
    const [booking, s] = await Promise.all([byToken(req.params.token), getSettings()]);
    if (!canClientChange(booking, s.freeCancelHours)) {
      throw new AppError(409, 'too_late', `Online changes close ${s.freeCancelHours} hours before your appointment. Please call the salon.`);
    }
    const moved = await moveBooking(booking.id, { day: body.date, time: body.time, stylistId: body.stylistId }, { staff: false });
    res.json({ booking: bookingDto(moved, s.timezone, { admin: false }) });
  });

  r.delete('/bookings/:token', bookingLimiter, async (req, res) => {
    const booking = await byToken(req.params.token);
    const cancelled = await cancelBooking(booking.id, { byClient: true });
    const s = await getSettings();
    res.json({
      booking: bookingDto(cancelled, s.timezone, { admin: false }),
      lateCancel: cancelled.lateCancel,
      message:
        (cancelled.lateCancel
          ? `Cancelled. This was less than ${s.freeCancelHours} hours before, so a fee may apply.`
          : 'Cancelled. No fee.') +
        (cancelled.paymentStatus === 'PAID'
          ? cancelled.lateCancel
            ? ' Please contact the salon about your online payment.'
            : ' The salon will refund your online payment.'
          : ''),
    });
  });

  return r;
}
