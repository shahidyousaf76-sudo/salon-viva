import { randomBytes, timingSafeEqual } from 'node:crypto';
import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { bookingInclude, getSettings, prisma } from '../db';
import { bookingDto } from '../dto';
import { AppError } from '../lib/errors';
import type { Account } from '@prisma/client';
import { requireCustomer, resendChallenge, startChallenge, verifyChallenge, whatsappSignInEnabled } from '../services/accountService';
import { canClientChange } from '../services/bookingService';
import { authorizeUrl, fetchProfile, Provider, providerEnabled } from '../services/oauthService';

const COOKIE = 'sv_oauth';
const COOKIE_PATH = '/api/account/oauth';
const emailBody = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email').max(200) });
const phoneBody = z.object({ phone: z.string().trim().min(1, 'Enter your mobile number').max(30) });
const challengeBody = z.object({ challengeId: z.string().min(1).max(60) });
const verifyBody = challengeBody.extend({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6 digits') });
const provider = z.enum(['google', 'facebook']);

const accountDto = (a: Account) => ({ email: a.email, phone: a.phone, name: a.name });

function readCookie(req: Request): string | undefined {
  const pair = req.headers.cookie?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1);
}

/** Customer sign-in: email, Google or Facebook, always followed by a code sent by email. Or a phone number, with the code by WhatsApp. */
export function accountRouter(limits: { general: RequestHandler; codes: RequestHandler; checks: RequestHandler }): Router {
  const r = Router();
  r.use(limits.general);
  // Generic so routes behind a limiter keep typed :params
  const limit = (l: RequestHandler) => <P>(req: Request<P>, res: Response, next: NextFunction) => l(req as unknown as Request, res, next);

  r.get('/options', (_req, res) => {
    res.json({ google: providerEnabled('google'), facebook: providerEnabled('facebook'), whatsapp: whatsappSignInEnabled });
  });

  r.post('/code', limit(limits.codes), async (req, res) => {
    res.json(await startChallenge({ email: emailBody.parse(req.body).email, method: 'EMAIL' }));
  });

  r.post('/whatsapp-code', limit(limits.codes), async (req, res) => {
    res.json(await startChallenge({ phone: phoneBody.parse(req.body).phone, method: 'PHONE' }));
  });

  r.post('/resend', limit(limits.codes), async (req, res) => {
    res.json(await resendChallenge(challengeBody.parse(req.body).challengeId));
  });

  r.post('/verify', limit(limits.checks), async (req, res) => {
    const body = verifyBody.parse(req.body);
    const { token, account } = await verifyChallenge(body.challengeId, body.code);
    res.json({ token, account: accountDto(account) });
  });

  r.get('/me', async (req, res) => {
    const account = await requireCustomer(req);
    res.json({ account: accountDto(account) });
  });

  // Upcoming bookings of the signed-in customer. The tokens open "manage my booking".
  r.get('/bookings', async (req, res) => {
    const account = await requireCustomer(req);
    const s = await getSettings();
    const bookings = await prisma.booking.findMany({
      where: {
        status: 'CONFIRMED',
        startsAt: { gt: new Date() },
        // Someone who proved they own a number also sees what staff booked for it
        OR: [{ accountId: account.id }, ...(account.phone ? [{ client: { phone: account.phone } }] : [])],
      },
      include: bookingInclude,
      orderBy: { startsAt: 'asc' },
      take: 50,
    });
    res.set('Cache-Control', 'no-store');
    res.json({
      freeCancelHours: s.freeCancelHours,
      bookings: bookings.map((b) => ({
        booking: bookingDto(b, s.timezone, { admin: false }),
        manageToken: b.manageToken,
        canChangeOnline: canClientChange(b, s.freeCancelHours),
      })),
    });
  });

  const enabled = (value: unknown): Provider => {
    const p = provider.safeParse(value);
    if (!p.success || !providerEnabled(p.data)) throw new AppError(404, 'not_available', 'This sign-in method is not available');
    return p.data;
  };

  r.get('/oauth/:provider', limit(limits.codes), (req, res) => {
    const p = enabled(req.params.provider);
    const state = randomBytes(24).toString('base64url');
    // Ties the answer to this browser
    res.cookie(COOKIE, `${p}.${state}`, { httpOnly: true, sameSite: 'lax', secure: config.isProd, path: COOKIE_PATH, maxAge: 600_000 });
    res.redirect(authorizeUrl(p, state));
  });

  r.get('/oauth/:provider/callback', limit(limits.checks), async (req, res) => {
    const p = enabled(req.params.provider);
    res.clearCookie(COOKIE, { path: COOKIE_PATH });
    // In the fragment, so it stays out of server logs
    const back = (params: Record<string, string>) =>
      res.redirect(`${config.PUBLIC_SITE_URL.replace(/\/$/, '')}/book#${new URLSearchParams(params)}`);

    const expected = Buffer.from(readCookie(req) ?? '');
    const given = Buffer.from(`${p}.${String(req.query.state ?? '')}`);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return back({ signin_error: 'expired' });
    if (typeof req.query.code !== 'string') return back({ signin_error: 'cancelled' });

    try {
      const profile = await fetchProfile(p, req.query.code);
      const c = await startChallenge({ ...profile, method: p === 'google' ? 'GOOGLE' : 'FACEBOOK' });
      return back({ challenge: c.challengeId, email: c.sentTo, ...(c.devCode ? { dev_code: c.devCode } : {}) });
    } catch (err) {
      if (!(err instanceof AppError)) console.error(`[account] ${p} sign-in failed:`, err);
      return back({ signin_error: err instanceof AppError ? err.code : 'failed' });
    }
  });

  return r;
}
