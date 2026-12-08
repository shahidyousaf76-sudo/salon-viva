/** Shapes returned by the Salon Viva API (see the backend README). */

export interface OpeningHours {
  weekday: number; // 0 = Sunday
  open: string | null;
  close: string | null;
}

export interface Salon {
  name: string;
  address: string;
  phone: string;
  email: string;
  timezone: string;
  currency: string;
  freeCancelHours: number;
  maxDaysAhead: number;
  /** False until the backend has a Stripe key */
  onlinePayment: boolean;
  openingHours: OpeningHours[];
}

export interface Service {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  price: number;
  stylistIds: string[];
}

export interface Category {
  id: string;
  name: string;
  services: Service[];
}

export interface Stylist {
  id: string;
  name: string;
  title: string;
  bio: string;
  photoUrl: string | null;
  workingDays: number[];
  serviceIds: string[];
}

export interface Slot {
  time: string;
  stylistIds: string[];
}

export interface DayAvailability {
  date: string;
  freeSlots: number;
}

export type BookingStatus = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export type PaymentMethod = 'IN_SHOP' | 'ONLINE';
export type PaymentStatus = 'UNPAID' | 'PAID' | 'REFUNDED';

export interface Booking {
  reference: string;
  status: BookingStatus;
  date: string;
  start: string;
  end: string;
  startsAt: string;
  endsAt: string;
  stylist: { id: string; name: string };
  services: { id: string; name: string; price: number; durationMin: number }[];
  totalPrice: number;
  durationMin: number;
  notes: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  client: { name: string };
}

export interface NewBooking {
  serviceIds: string[];
  stylistId: string;
  date: string;
  time: string;
  client: { name: string; phone: string; marketingConsent: boolean };
  notes: string;
  paymentMethod: PaymentMethod;
  privacyConsent: boolean;
}
