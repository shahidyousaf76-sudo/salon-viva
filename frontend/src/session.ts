export interface Session {
  token: string;
  /** One of email and phone is set: the one they proved they own */
  email: string | null;
  phone: string | null;
  name: string;
}

const KEY = 'salon-viva-session';

// Storage can be blocked; signing in then lasts until the page is closed
export function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Session> | null;
    if (!s || typeof s.token !== 'string' || !(s.email || s.phone)) return null;
    return { token: s.token, email: s.email ?? null, phone: s.phone ?? null, name: s.name ?? '' };
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {
    // nothing to do
  }
}

const RETURN = 'salon-viva-return';

/** Google and Facebook always come back to /book. This brings the customer to My bookings instead. */
export function returnToMyBookings() {
  try {
    sessionStorage.setItem(RETURN, '/my-bookings');
  } catch {
    // they open My bookings again
  }
}

export function resumeSignIn() {
  try {
    if (window.location.pathname !== '/book' || !readSignInReturn(window.location.hash)) return;
    if (sessionStorage.getItem(RETURN)) window.history.replaceState(null, '', `/my-bookings${window.location.hash}`);
    sessionStorage.removeItem(RETURN);
  } catch {
    // stays on the booking page
  }
}

const DRAFT = 'salon-viva-draft';

/** The unfinished booking, kept while the customer visits Google or Facebook */
export interface Draft {
  stylistId: string;
  date: string | null;
  time: string | null;
}

export function saveDraft(draft: Draft) {
  try {
    sessionStorage.removeItem(RETURN);
    sessionStorage.setItem(DRAFT, JSON.stringify(draft));
  } catch {
    // they choose a time again
  }
}

export function takeDraft(): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Draft | null;
    sessionStorage.removeItem(DRAFT);
    return d && typeof d.stylistId === 'string' ? d : null;
  } catch {
    return null;
  }
}

/** What Google or Facebook sign-in brought back in the address */
export interface SignInReturn {
  challenge?: Challenge;
  error?: string;
}

export interface Challenge {
  challengeId: string;
  channel: 'email' | 'whatsapp';
  /** Partly hidden address or number */
  sentTo: string;
  resendSeconds: number;
  devCode?: string;
}

const ERRORS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled. Choose how you would like to continue.',
  expired: 'That sign-in took too long. Please try again.',
  no_email: "We didn't get an email address. Please continue with email instead.",
  code_wait: 'We just sent you a code. Please wait a minute and try again.',
  code_limit: 'Too many codes for this email. Please try again in an hour.',
};

export function readSignInReturn(hash: string): SignInReturn | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const challengeId = p.get('challenge');
  if (challengeId) return { challenge: { challengeId, channel: 'email', sentTo: p.get('email') ?? '', resendSeconds: 60, devCode: p.get('dev_code') ?? undefined } };
  const error = p.get('signin_error');
  return error ? { error: ERRORS[error] ?? 'Sign-in did not work. Please try again, or continue with email.' } : null;
}
