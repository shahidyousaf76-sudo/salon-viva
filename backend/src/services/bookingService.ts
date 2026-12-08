import { randomBytes } from 'node:crypto';
import { BookingSource, PaymentMethod, Prisma } from '@prisma/client';
import { bookingInclude, FullBooking, getSettings, prisma } from '../db';
import { AppError, notFound, slotTaken } from '../lib/errors';
import { normalizePhone } from '../lib/phone';
import { fromHm, localToUtc } from '../lib/time';
import { getDaySlots, resolveServices } from './availabilityService';
import * as notify from './notify';
import { closeCheckout } from './paymentService';

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeReference(): string {
  return 'SV-' + [...randomBytes(5)].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
}

export function makeManageToken(): string {
  return randomBytes(24).toString('base64url');
}

/** Fire-and-forget: a failed email or SMS must never undo a booking */
function send(task: () => Promise<void>) {
  task().catch((err) => console.error('[notify] failed:', err));
}

/**
 * Locks the stylist row so two requests for the same stylist run one after the other,
 * then checks for clashes. This is what stops double-booking.
 */
async function lockAndCheck(
  tx: Prisma.TransactionClient,
  stylistId: string,
  startsAt: Date,
  endsAt: Date,
  bufferMin: number,
  ignoreBookingId?: string,
) {
  await tx.$queryRaw`SELECT id FROM "Stylist" WHERE id = ${stylistId} FOR UPDATE`;
  const gap = bufferMin * 60_000;
  const clash = await tx.booking.findFirst({
    where: {
      stylistId,
      status: 'CONFIRMED',
      startsAt: { lt: new Date(endsAt.getTime() + gap) },
      endsAt: { gt: new Date(startsAt.getTime() - gap) },
      ...(ignoreBookingId ? { id: { not: ignoreBookingId } } : {}),
    },
    select: { id: true },
  });
  if (clash) throw slotTaken();
  const off = await tx.timeOff.findFirst({
    where: { stylistId, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
    select: { id: true },
  });
  if (off) throw slotTaken();
}

export interface ClientInput {
  name: string;
  phone: string;
  email?: string;
  marketingConsent?: boolean;
}

/** Finds a client by phone number or creates one. Online bookings never overwrite an existing client's details. */
async function findOrCreateClient(tx: Prisma.TransactionClient, input: ClientInput, privacyConsent: boolean) {
  const phone = normalizePhone(input.phone);
  if (!phone) {
    throw new AppError(400, 'invalid_phone', 'Enter a valid phone number, e.g. 20 12 34 56 or +46 70 123 45 67', {
      field: 'client.phone',
    });
  }
  const existing = await tx.client.findUnique({ where: { phone } });
  if (existing) {
    return tx.client.update({
      where: { id: existing.id },
      data: {
        ...(!existing.email && input.email ? { email: input.email } : {}),
        ...(privacyConsent ? { privacyConsentAt: new Date() } : {}),
      },
    });
  }
  return tx.client.create({
    data: {
      name: input.name,
      phone,
      email: input.email ?? null,
      marketingConsent: input.marketingConsent ?? false,
      privacyConsentAt: privacyConsent ? new Date() : null,
    },
  });
}

export interface CreateBookingInput {
  serviceIds: string[];
  stylistId: string; // id or "any"
  day: string;
  time: string;
  clientId?: string;
  client?: ClientInput;
  notes: string;
  source: BookingSource;
  paymentMethod?: PaymentMethod;
  accountId?: string;
  privacyConsent: boolean;
  staff: boolean;
  ignoreLeadTime?: boolean;
}

export async function createBooking(input: CreateBookingInput): Promise<FullBooking> {
  const settings = await getSettings();
  const start = fromHm(input.time);

  const { slots, durationMin } = await getDaySlots({
    day: input.day,
    serviceIds: input.serviceIds,
    stylistId: input.stylistId,
    staff: input.staff,
    ignoreLeadTime: input.ignoreLeadTime,
  });
  const slot = slots.find((s) => s.start === start);
  if (!slot) throw slotTaken();

  const services = await resolveServices(input.serviceIds, { includeInactive: input.staff });
  const startsAt = localToUtc(input.day, start, settings.timezone);
  const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);

  // Try the least busy free stylist first; if someone grabbed them a moment ago, try the next.
  let lastError: unknown;
  for (const stylistId of slot.stylistIds) {
    try {
      const booking = await prisma.$transaction(async (tx) => {
        await lockAndCheck(tx, stylistId, startsAt, endsAt, settings.bufferMin);
        const client = input.clientId
          ? await tx.client.findUnique({ where: { id: input.clientId } })
          : await findOrCreateClient(tx, input.client!, input.privacyConsent);
        if (!client) throw notFound('Client');
        return tx.booking.create({
          data: {
            reference: makeReference(),
            manageToken: makeManageToken(),
            clientId: client.id,
            stylistId,
            startsAt,
            endsAt,
            source: input.source,
            paymentMethod: input.paymentMethod,
            accountId: input.accountId,
            notes: input.notes,
            services: {
              create: services.map((s) => ({
                serviceId: s.id,
                name: s.name,
                price: s.price,
                durationMin: s.durationMin,
              })),
            },
          },
          include: bookingInclude,
        });
      });
      send(() => notify.bookingConfirmed(booking, settings));
      return booking;
    } catch (err) {
      if (err instanceof AppError && err.code === 'slot_taken') {
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  throw lastError ?? slotTaken();
}

export async function moveBooking(
  bookingId: string,
  to: { day: string; time: string; stylistId?: string },
  opts: { staff: boolean; ignoreLeadTime?: boolean; notifyClient?: boolean },
): Promise<FullBooking> {
  const settings = await getSettings();
  const existing = await prisma.booking.findUnique({ where: { id: bookingId }, include: { services: true } });
  if (!existing) throw notFound('Booking');
  if (existing.status !== 'CONFIRMED') {
    throw new AppError(409, 'not_active', 'Only confirmed bookings can be moved');
  }

  const start = fromHm(to.time);
  const stylistId = to.stylistId ?? existing.stylistId;
  const { slots } = await getDaySlots({
    day: to.day,
    serviceIds: existing.services.map((s) => s.serviceId),
    stylistId,
    ignoreBookingId: existing.id,
    staff: opts.staff,
    ignoreLeadTime: opts.ignoreLeadTime,
  });
  if (!slots.some((s) => s.start === start)) throw slotTaken();

  const durationMin = existing.services.reduce((sum, s) => sum + s.durationMin, 0);
  const startsAt = localToUtc(to.day, start, settings.timezone);
  const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);

  const updated = await prisma.$transaction(async (tx) => {
    await lockAndCheck(tx, stylistId, startsAt, endsAt, settings.bufferMin, existing.id);
    return tx.booking.update({
      where: { id: existing.id },
      data: { stylistId, startsAt, endsAt, reminderSentAt: null },
      include: bookingInclude,
    });
  });
  if (opts.notifyClient !== false) send(() => notify.bookingMoved(updated, settings));
  return updated;
}

export async function cancelBooking(
  bookingId: string,
  opts: { byClient: boolean; notifyClient?: boolean },
): Promise<FullBooking> {
  const settings = await getSettings();
  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing) throw notFound('Booking');
  if (existing.status !== 'CONFIRMED') {
    throw new AppError(409, 'not_active', 'This booking is already cancelled or finished');
  }
  const hoursLeft = (existing.startsAt.getTime() - Date.now()) / 3_600_000;
  const lateCancel = opts.byClient && hoursLeft < settings.freeCancelHours;

  const updated = await prisma.booking.update({
    where: { id: existing.id },
    data: { status: 'CANCELLED', lateCancel },
    include: bookingInclude,
  });
  closeCheckout(updated).catch((err) => console.error(`[payment] could not close checkout for ${updated.reference}:`, err));
  if (opts.notifyClient !== false) send(() => notify.bookingCancelled(updated, settings));
  return updated;
}

/** Clients may change their own booking online until the free-cancellation deadline */
export function canClientChange(booking: { startsAt: Date; status: string }, freeCancelHours: number): boolean {
  return booking.status === 'CONFIRMED' && booking.startsAt.getTime() - Date.now() >= freeCancelHours * 3_600_000;
}
