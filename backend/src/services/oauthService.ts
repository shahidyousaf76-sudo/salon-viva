import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config';
import { AppError } from '../lib/errors';

export type Provider = 'google' | 'facebook';

const keys = {
  google: { id: config.GOOGLE_CLIENT_ID, secret: config.GOOGLE_CLIENT_SECRET },
  facebook: { id: config.FACEBOOK_APP_ID, secret: config.FACEBOOK_APP_SECRET },
};

export const providerEnabled = (p: Provider) => Boolean(keys[p].id && keys[p].secret);

const redirectUri = (p: Provider) => `${config.PUBLIC_API_URL.replace(/\/$/, '')}/api/account/oauth/${p}/callback`;

const FACEBOOK = 'https://graph.facebook.com/v23.0';

export function authorizeUrl(p: Provider, state: string): string {
  const params = new URLSearchParams({
    client_id: keys[p].id!,
    redirect_uri: redirectUri(p),
    response_type: 'code',
    state,
    scope: p === 'google' ? 'openid email profile' : 'email,public_profile',
  });
  return (p === 'google' ? 'https://accounts.google.com/o/oauth2/v2/auth?' : 'https://www.facebook.com/v23.0/dialog/oauth?') + params;
}

async function json(res: Response): Promise<unknown> {
  if (!res.ok) throw new Error(`provider responded ${res.status}`);
  return res.json();
}

const tokenShape = z.object({ access_token: z.string() });
const profileShape = z.object({ email: z.string().email().optional(), name: z.string().optional() });

/** Swaps the code from Google or Facebook for the person's name and email */
export async function fetchProfile(p: Provider, code: string): Promise<{ email: string; name: string }> {
  const timeout = AbortSignal.timeout(10_000);
  const form = new URLSearchParams({
    client_id: keys[p].id!,
    client_secret: keys[p].secret!,
    redirect_uri: redirectUri(p),
    code,
    ...(p === 'google' ? { grant_type: 'authorization_code' } : {}),
  });
  const { access_token } = tokenShape.parse(
    await json(
      await fetch(p === 'google' ? 'https://oauth2.googleapis.com/token' : `${FACEBOOK}/oauth/access_token`, {
        method: 'POST',
        body: form,
        signal: timeout,
      }),
    ),
  );
  const url =
    p === 'google'
      ? 'https://openidconnect.googleapis.com/v1/userinfo'
      : `${FACEBOOK}/me?fields=name,email&appsecret_proof=${createHmac('sha256', keys.facebook.secret!).update(access_token).digest('hex')}`;
  const profile = profileShape.parse(
    await json(await fetch(url, { headers: { Authorization: `Bearer ${access_token}` }, signal: timeout })),
  );
  if (!profile.email) throw new AppError(400, 'no_email', 'No email address was shared');
  return { email: profile.email, name: profile.name ?? '' };
}
