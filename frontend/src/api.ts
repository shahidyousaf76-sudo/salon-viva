import type { Challenge } from './session';
import type { Booking, Category, DayAvailability, NewBooking, Salon, Slot, Stylist } from './types';

// Empty while developing: Vite forwards /api to the backend. Set VITE_API_URL when the site is hosted elsewhere.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError(0, 'network', "We can't reach the salon right now. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const e = body?.error;
    throw new ApiError(
      res.status,
      e?.code ?? 'unknown',
      e?.message ?? 'Something went wrong. Please try again.',
      e?.details?.fieldErrors ?? {},
    );
  }
  return body as T;
}

const query = (params: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();

/** Opens Google or Facebook sign-in */
export const oauthUrl = (provider: 'google' | 'facebook') => `${BASE}/api/account/oauth/${provider}`;

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const api = {
  signInOptions: () => request<{ google: boolean; facebook: boolean; whatsapp: boolean }>('/api/account/options'),

  sendCode: (email: string) => request<Challenge>('/api/account/code', post({ email })),

  sendWhatsappCode: (phone: string) => request<Challenge>('/api/account/whatsapp-code', post({ phone })),

  resendCode: (challengeId: string) => request<Challenge>('/api/account/resend', post({ challengeId })),

  verifyCode: (challengeId: string, code: string) =>
    request<{ token: string; account: { email: string | null; phone: string | null; name: string } }>('/api/account/verify', post({ challengeId, code })),

  myBookings: (token: string) =>
    request<{ freeCancelHours: number; bookings: { booking: Booking; manageToken: string; canChangeOnline: boolean }[] }>('/api/account/bookings', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  salon: () => request<Salon>('/api/salon'),

  services: () => request<{ categories: Category[] }>('/api/services').then((r) => r.categories),

  stylists: () => request<{ stylists: Stylist[] }>('/api/stylists').then((r) => r.stylists),

  days: (serviceIds: string[], stylistId: string, from: string, days: number) =>
    request<{ days: DayAvailability[] }>(
      `/api/availability/days?${query({ serviceIds: serviceIds.join(','), stylistId, from, days })}`,
    ).then((r) => r.days),

  slots: (serviceIds: string[], stylistId: string, date: string) =>
    request<{ slots: Slot[] }>(
      `/api/availability?${query({ serviceIds: serviceIds.join(','), stylistId, date })}`,
    ).then((r) => r.slots),

  book: (body: NewBooking, token: string) =>
    request<{ booking: Booking; manageToken: string }>('/api/bookings', {
      ...post(body),
      headers: { Authorization: `Bearer ${token}` },
    }),

  getBooking: (token: string) =>
    request<{ booking: Booking; canChangeOnline: boolean; freeCancelHours: number }>(
      `/api/bookings/${encodeURIComponent(token)}`,
    ),

  /** Address of the Stripe payment page */
  checkout: (token: string) =>
    request<{ url: string }>(`/api/bookings/${encodeURIComponent(token)}/checkout`, { method: 'POST' }).then((r) => r.url),

  /** Asks whether the payment went through */
  checkPayment: (token: string) =>
    request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(token)}/payment`, { method: 'POST' }),

  moveBooking: (token: string, date: string, time: string) =>
    request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(token)}`, {
      method: 'PATCH',
      body: JSON.stringify({ date, time }),
    }),

  cancelBooking: (token: string) =>
    request<{ booking: Booking; lateCancel: boolean; message: string }>(`/api/bookings/${encodeURIComponent(token)}`, {
      method: 'DELETE',
    }),
};
