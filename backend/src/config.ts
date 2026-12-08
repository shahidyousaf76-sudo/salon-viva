import 'dotenv/config';
import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('12h'),
  FRONTEND_URLS: z.string().default('http://localhost:3000'),
  PUBLIC_SITE_URL: z.string().default('http://localhost:3000'),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('Salon Viva <booking@salonviva.dk>'),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),
  /** WhatsApp sender in the form +4512345678, and Twilio's id (HX…) of the approved code message */
  TWILIO_WHATSAPP_FROM: z.string().optional(),
  TWILIO_WHATSAPP_CONTENT_SID: z.string().optional(),
  /** Country codes that may get sign-in codes by WhatsApp. Keeps strangers from running up costs with foreign numbers. */
  WHATSAPP_COUNTRY_CODES: z.string().default('45'),
  /** Where Google and Facebook send people back to */
  PUBLIC_API_URL: z.string().default('http://localhost:4000'),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  FACEBOOK_APP_ID: z.string().optional(),
  FACEBOOK_APP_SECRET: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  ENABLE_REMINDERS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables. Check your .env file:');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const config = {
  ...parsed.data,
  frontendUrls: parsed.data.FRONTEND_URLS.split(',').map((s) => s.trim()).filter(Boolean),
  whatsappCountryCodes: parsed.data.WHATSAPP_COUNTRY_CODES.split(',').map((s) => s.replace(/\D/g, '')).filter(Boolean),
  isProd: parsed.data.NODE_ENV === 'production',
};
