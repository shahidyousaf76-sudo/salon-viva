import type { FullBooking } from './db';
import { toHm, utcToLocal } from './lib/time';

/** Shapes a booking for the API. Public responses leave out other people's data and internal ids. */
export function bookingDto(b: FullBooking, tz: string, opts: { admin: boolean }) {
  const start = utcToLocal(b.startsAt, tz);
  const end = utcToLocal(b.endsAt, tz);
  const base = {
    reference: b.reference,
    status: b.status,
    date: start.day,
    start: toHm(start.minutes),
    end: toHm(end.minutes),
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    stylist: { id: b.stylist.id, name: b.stylist.name },
    services: b.services.map((s) => ({ id: s.serviceId, name: s.name, price: s.price, durationMin: s.durationMin })),
    totalPrice: b.services.reduce((sum, s) => sum + s.price, 0),
    durationMin: b.services.reduce((sum, s) => sum + s.durationMin, 0),
    notes: b.notes,
    paymentMethod: b.paymentMethod,
    paymentStatus: b.paymentStatus,
  };
  if (!opts.admin) return { ...base, client: { name: b.client.name } };
  return {
    ...base,
    id: b.id,
    source: b.source,
    lateCancel: b.lateCancel,
    reminderSent: Boolean(b.reminderSentAt),
    createdAt: b.createdAt.toISOString(),
    client: { id: b.client.id, name: b.client.name, phone: b.client.phone, email: b.client.email, notes: b.client.notes },
  };
}
