import { Prisma, PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

/** A booking with everything needed to show it or send a message about it */
export const bookingInclude = {
  services: true,
  stylist: { select: { id: true, name: true } },
  client: true,
} satisfies Prisma.BookingInclude;

export type FullBooking = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export async function getSettings() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!settings) throw new Error('Salon settings are missing. Run "npm run db:seed" first.');
  return settings;
}
