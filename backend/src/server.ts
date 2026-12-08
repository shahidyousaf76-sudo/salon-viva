import { config } from './config'; // first: validates .env
import { createApp } from './app';
import { prisma } from './db';
import { startReminderJob } from './jobs/reminders';

const app = createApp();
const server = app.listen(config.PORT, () => {
  console.info(`Salon Viva API running on http://localhost:${config.PORT}`);
});

const reminderJob = config.ENABLE_REMINDERS ? startReminderJob() : null;

function shutdown(signal: string) {
  console.info(`${signal} received, shutting down`);
  reminderJob?.stop();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
