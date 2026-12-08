import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Account, SignInMethod } from '@prisma/client';
import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { getSettings, prisma } from '../db';
import { AppError } from '../lib/errors';
import { normalizePhone } from '../lib/phone';
import { emailEnabled, sendSignInCode, sendSignInWhatsapp, whatsappEnabled } from './notify';

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;

// Separate keys, so a customer token can never pass as a staff token
const derive = (purpose: string) => createHmac('sha256', config.JWT_SECRET).update(purpose).digest('hex');
const TOKEN_SECRET = derive('customer-token');
const CODE_SECRET = derive('email-code');

const isLocalSite = ['localhost', '127.0.0.1'].includes(new URL(config.PUBLIC_SITE_URL).hostname);
/** On the developer's own computer without email or WhatsApp, the code is returned so the flow can be tried */
const showsCodes = { email: !config.isProd && !emailEnabled && isLocalSite, whatsapp: !config.isProd && !whatsappEnabled && isLocalSite };
export const whatsappSignInEnabled = whatsappEnabled || showsCodes.whatsapp;

const hashCode = (id: string, code: string) => createHmac('sha256', CODE_SECRET).update(`${id}:${code}`).digest('hex');

export const maskEmail = (email: string) => email.replace(/^(.).*(@.*)$/, '$1•••$2');

const maskPhone = (phone: string) => `${phone.slice(0, 3)} •••• ${phone.slice(-2)}`;

export interface Challenge {
  challengeId: string;
  channel: 'email' | 'whatsapp';
  /** Partly hidden address or number */
  sentTo: string;
  resendSeconds: number;
  devCode?: string;
}

type Target = { email: string } | { phone: string };

/** A phone number we are willing to message, in the form +4520123456 */
export function signInPhone(input: string): string {
  const phone = normalizePhone(input);
  if (!phone) throw new AppError(400, 'invalid_phone', 'Enter a valid mobile number, e.g. 20 12 34 56');
  // Eight digits follow +45; other countries vary
  if (!config.whatsappCountryCodes.some((c) => phone.startsWith(`+${c}`)) || (phone.startsWith('+45') && phone.length !== 11)) {
    throw new AppError(400, 'invalid_phone', 'We cannot message this number. Please use another number, or continue with email.');
  }
  return phone;
}

export async function startChallenge(input: Target & { name?: string; method: SignInMethod }): Promise<Challenge> {
  const byWhatsapp = 'phone' in input;
  const target: Target = byWhatsapp ? { phone: signInPhone(input.phone) } : { email: input.email.trim().toLowerCase() };
  const sends = byWhatsapp ? whatsappEnabled : emailEnabled;
  const shows = byWhatsapp ? showsCodes.whatsapp : showsCodes.email;
  if (!sends && !shows) {
    console.error(`[account] ${byWhatsapp ? 'WhatsApp is not configured' : 'SMTP_URL is empty'}, so sign-in codes cannot be sent`);
    throw new AppError(503, byWhatsapp ? 'whatsapp_unavailable' : 'email_unavailable', 'Sign-in is not available right now. Please call the salon to book.');
  }
  const now = Date.now();
  const recent = await prisma.emailCode.findMany({
    where: { ...target, createdAt: { gt: new Date(now - 3_600_000) } },
    orderBy: { createdAt: 'desc' },
  });
  if (recent[0] && now - recent[0].createdAt.getTime() < RESEND_SECONDS * 1000) {
    throw new AppError(429, 'code_wait', 'We just sent you a code. Please wait a minute before asking for another.');
  }
  if (recent.length >= MAX_CODES_PER_HOUR) {
    throw new AppError(429, 'code_limit', `Too many codes for this ${byWhatsapp ? 'number' : 'email'}. Please try again in an hour.`);
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await prisma.emailCode.deleteMany({ where: { createdAt: { lt: new Date(now - 24 * 3_600_000) } } });
  // Only the newest code works
  await prisma.emailCode.updateMany({ where: { ...target, usedAt: null }, data: { usedAt: new Date() } });
  const row = await prisma.emailCode.create({
    data: { ...target, name: (input.name ?? '').slice(0, 100), method: input.method, codeHash: '', expiresAt: new Date(now + CODE_MINUTES * 60_000) },
  });
  await prisma.emailCode.update({ where: { id: row.id }, data: { codeHash: hashCode(row.id, code) } });

  if (sends) {
    try {
      if ('phone' in target) await sendSignInWhatsapp(target.phone, code);
      else await sendSignInCode(target.email, code, (await getSettings()).salonName);
    } catch (err) {
      console.error(`[account] code ${byWhatsapp ? 'WhatsApp' : 'email'} failed:`, err);
      // The row stays, so failed sends count towards the limits too; its code is unusable
      await prisma.emailCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
      throw new AppError(502, byWhatsapp ? 'whatsapp_failed' : 'email_failed', `We could not send the code. Check the ${byWhatsapp ? 'number' : 'email address'} and try again in a minute.`);
    }
  }
  return {
    challengeId: row.id,
    channel: byWhatsapp ? 'whatsapp' : 'email',
    sentTo: 'phone' in target ? maskPhone(target.phone) : maskEmail(target.email),
    resendSeconds: RESEND_SECONDS,
    ...(shows ? { devCode: code } : {}),
  };
}

function targetOf(row: { email: string | null; phone: string | null }): Target {
  if (row.phone) return { phone: row.phone };
  if (row.email) return { email: row.email };
  throw new Error('A code needs an email or a phone number');
}

export async function resendChallenge(challengeId: string): Promise<Challenge> {
  const old = await prisma.emailCode.findUnique({ where: { id: challengeId } });
  if (!old) throw new AppError(404, 'challenge_gone', 'Please start again.');
  return startChallenge({ ...targetOf(old), name: old.name, method: old.method });
}

export async function verifyChallenge(challengeId: string, code: string): Promise<{ token: string; account: Account }> {
  // Counting the attempt first means parallel guesses can't get extra tries
  const { count } = await prisma.emailCode.updateMany({
    where: { id: challengeId, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (!count) throw new AppError(410, 'code_expired', 'This code no longer works. Please ask for a new one.');

  const row = await prisma.emailCode.findUniqueOrThrow({ where: { id: challengeId } });
  if (!timingSafeEqual(Buffer.from(hashCode(row.id, code)), Buffer.from(row.codeHash.padEnd(64, '0')))) {
    throw new AppError(400, 'wrong_code', 'That code is not right. Please check it and try again.');
  }
  const used = await prisma.emailCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (!used.count) throw new AppError(410, 'code_expired', 'This code no longer works. Please ask for a new one.');

  const target = targetOf(row);
  const account = await prisma.account.upsert({
    where: target,
    create: { ...target, name: row.name, method: row.method },
    update: { lastLoginAt: new Date(), method: row.method, ...(row.name ? { name: row.name } : {}) },
  });
  const token = jwt.sign({}, TOKEN_SECRET, { subject: account.id, audience: 'customer', expiresIn: '7d' });
  return { token, account };
}

export async function requireCustomer(req: Request): Promise<Account> {
  const signIn = () => new AppError(401, 'sign_in_required', 'Please sign in to book.');
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw signIn();
  let id: string | undefined;
  try {
    id = jwt.verify(header.slice(7), TOKEN_SECRET, { audience: 'customer', algorithms: ['HS256'] }).sub as string | undefined;
  } catch {
    throw signIn();
  }
  const account = id ? await prisma.account.findUnique({ where: { id } }) : null;
  if (!account) throw signIn();
  return account;
}
