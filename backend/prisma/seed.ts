/**
 * Fills an empty database with Salon Viva's starting data:
 * settings, opening hours, 3 stylists, 4 categories, 12 services and the owner login.
 * Run with: npm run db:seed   (safe to run again: it skips if services already exist)
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const hm = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

async function main() {
  await prisma.settings.upsert({
    where: { id: 1 },
    create: { id: 1, salonName: 'Salon Viva', timezone: 'Europe/Copenhagen' },
    update: {},
  });

  if ((await prisma.service.count()) > 0) {
    console.info('Services already exist, skipping seed.');
    return;
  }

  // Tue–Fri 09–18, Sat 09–15, closed Sun–Mon
  const opening: [number, string, string][] = [
    [2, '09:00', '18:00'],
    [3, '09:00', '18:00'],
    [4, '09:00', '18:00'],
    [5, '09:00', '18:00'],
    [6, '09:00', '15:00'],
  ];
  await prisma.openingHours.createMany({
    data: opening.map(([weekday, o, c]) => ({ weekday, openMin: hm(o), closeMin: hm(c) })),
  });

  const categories = Object.fromEntries(
    await Promise.all(
      ['Cuts', 'Colour', 'Styling', 'Treatments'].map(async (name, i) => [
        name,
        await prisma.serviceCategory.create({ data: { name, sortOrder: i } }),
      ]),
    ),
  );

  const services: [string, string, string, number, number][] = [
    // key, category, name|description, minutes, price (kr.)
    ['wcut', 'Cuts', "Women's cut & blow-dry|Consultation, wash, cut and finish", 60, 595],
    ['mcut', 'Cuts', "Men's cut|Wash, cut and style", 30, 375],
    ['kcut', 'Cuts', "Children's cut|Under 12 years", 30, 275],
    ['fringe', 'Cuts', 'Fringe trim|Quick tidy between cuts', 15, 95],
    ['roots', 'Colour', 'Root colour|Regrowth up to 3 cm', 90, 795],
    ['full', 'Colour', 'Full colour|All-over colour, any length', 120, 1095],
    ['balay', 'Colour', 'Balayage|Hand-painted lightening + toner', 180, 1895],
    ['toner', 'Colour', 'Toner / gloss|Refresh tone and shine', 30, 395],
    ['blow', 'Styling', 'Blow-dry|Wash and smooth or volume finish', 45, 395],
    ['updo', 'Styling', 'Updo / event styling|Weddings, parties, photo shoots', 60, 695],
    ['bond', 'Treatments', 'Bond repair treatment|Strengthens colour-treated hair', 30, 345],
    ['scalp', 'Treatments', 'Scalp treatment|Exfoliating scrub and massage', 30, 295],
  ];
  const ids: Record<string, string> = {};
  for (const [i, [key, cat, text, durationMin, price]] of services.entries()) {
    const [name, description] = text.split('|');
    const s = await prisma.service.create({
      data: { name, description, durationMin, price, categoryId: categories[cat].id, sortOrder: i },
    });
    ids[key] = s.id;
  }

  const team = [
    {
      name: 'Maja',
      title: 'Colour specialist',
      bio: 'Balayage, blondes and colour corrections.',
      days: [2, 3, 4, 5],
      services: ['wcut', 'kcut', 'fringe', 'roots', 'full', 'balay', 'toner', 'blow', 'bond', 'scalp'],
    },
    {
      name: 'Jonas',
      title: 'Cuts & barbering',
      bio: 'Precise short cuts, fades and grown-out shapes.',
      days: [2, 3, 4, 6],
      services: ['wcut', 'mcut', 'kcut', 'fringe', 'toner', 'blow', 'bond', 'scalp'],
    },
    {
      name: 'Sofie',
      title: 'Styling & bridal',
      bio: 'Event hair, updos and long-hair cuts.',
      days: [3, 4, 5, 6],
      services: ['wcut', 'kcut', 'fringe', 'roots', 'toner', 'blow', 'updo', 'bond', 'scalp'],
    },
  ];
  for (const [i, m] of team.entries()) {
    await prisma.stylist.create({
      data: {
        name: m.name,
        title: m.title,
        bio: m.bio,
        sortOrder: i,
        services: { connect: m.services.map((k) => ({ id: ids[k] })) },
        workingHours: {
          create: m.days.map((weekday) => {
            const o = opening.find((x) => x[0] === weekday)!;
            return { weekday, startMin: hm(o[1]), endMin: hm(o[2]) };
          }),
        },
      },
    });
  }

  const email = (process.env.ADMIN_EMAIL ?? 'owner@salonviva.dk').toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? 'change-me-now';
  await prisma.user.upsert({
    where: { email },
    create: { email, passwordHash: await bcrypt.hash(password, 12), role: 'OWNER' },
    update: {},
  });

  console.info(`Seeded Salon Viva. Owner login: ${email}`);
  if (password === 'change-me-now') console.warn('Change the owner password before going live!');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
