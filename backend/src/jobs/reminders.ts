import cron from 'node-cron';
import { bookingInclude, getSettings, prisma } from '../db';
import { bookingReminder } from '../services/notify';

let running = false;

/** Sends an SMS/email reminder about 24 hours before each appointment. Runs every 10 minutes. */
export async function sendDueReminders(now = new Date()): Promise<number> {
  if (running) return 0;
  running = true;
  try {
    const settings = await getSettings();
    const due = await prisma.booking.findMany({
      where: {
        status: 'CONFIRMED',
        reminderSentAt: null,
        startsAt: { gt: now, lte: new Date(now.getTime() + 24 * 3_600_000) },
        // Skip bookings made in the last hour; the confirmation is reminder enough
        createdAt: { lt: new Date(now.getTime() - 3_600_000) },
      },
      include: bookingInclude,
      take: 200,
    });
    let sent = 0;
    for (const b of due) {
      try {
        await bookingReminder(b, settings);
        await prisma.booking.update({ where: { id: b.id }, data: { reminderSentAt: new Date() } });
        sent++;
      } catch (err) {
        console.error(`[reminders] booking ${b.reference} failed:`, err);
      }
    }
    if (sent) console.info(`[reminders] sent ${sent}`);
    return sent;
  } finally {
    running = false;
  }
}

export function startReminderJob() {
  return cron.schedule('*/10 * * * *', () => {
    sendDueReminders().catch((err) => console.error('[reminders]', err));
  });
}
