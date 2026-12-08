import Stripe from 'stripe';
import { config } from '../config';
import { bookingInclude, FullBooking, getSettings, prisma } from '../db';
import { AppError } from '../lib/errors';

const stripe = config.STRIPE_SECRET_KEY ? new Stripe(config.STRIPE_SECRET_KEY) : null;

/** Without a Stripe key the website only offers payment in the shop */
export const onlinePaymentEnabled = stripe !== null;

const unavailable = () =>
  new AppError(409, 'payment_unavailable', 'Online payment is not available right now. You can pay in the salon.');

function client(): Stripe {
  if (!stripe) throw unavailable();
  return stripe;
}

export function assertOnlinePaymentEnabled() {
  client();
}

/** Opens (or reopens) the Stripe payment page for a booking and returns its address */
export async function startCheckout(booking: FullBooking): Promise<string> {
  const api = client();
  if (booking.paymentStatus !== 'UNPAID') throw new AppError(409, 'already_paid', 'This booking is already paid');
  if (booking.status !== 'CONFIRMED') throw new AppError(409, 'not_active', 'Only confirmed bookings can be paid');

  const settings = await getSettings();
  const total = booking.services.reduce((sum, s) => sum + s.price, 0);
  if (total <= 0) throw unavailable();

  try {
    if (booking.stripeSessionId) {
      const previous = await api.checkout.sessions.retrieve(booking.stripeSessionId);
      if (previous.status === 'open' && previous.url) return previous.url;
      if (previous.payment_status === 'paid') {
        await recordPayment(previous);
        throw new AppError(409, 'already_paid', 'This booking is already paid');
      }
      // Some methods take a while; a second payment page could charge twice
      if (previous.status === 'complete') {
        throw new AppError(409, 'payment_processing', 'Your payment is being processed. Please check again later.');
      }
    }

    const page = `${config.PUBLIC_SITE_URL.replace(/\/$/, '')}/booking/${booking.manageToken}`;
    const session = await api.checkout.sessions.create(
      {
        mode: 'payment',
        // Card, Apple Pay, MobilePay etc. are switched on and off in the Stripe dashboard
        line_items: booking.services.map((s) => ({
          quantity: 1,
          price_data: {
            currency: settings.currency.toLowerCase(),
            unit_amount: s.price * 100, // whole kroner → øre
            product_data: { name: s.name },
          },
        })),
        client_reference_id: booking.reference,
        metadata: { bookingId: booking.id },
        payment_intent_data: { description: `${settings.salonName} ${booking.reference}`, metadata: { bookingId: booking.id } },
        ...(booking.client.email ? { customer_email: booking.client.email } : {}),
        success_url: `${page}?payment=success`,
        cancel_url: `${page}?payment=cancelled`,
      },
      // Two clicks at once get the same session instead of two
      { idempotencyKey: `checkout-${booking.id}-${booking.stripeSessionId ?? 'first'}` },
    );
    if (!session.url) throw unavailable();
    await prisma.booking.update({
      where: { id: booking.id },
      data: { stripeSessionId: session.id, paymentMethod: 'ONLINE' },
    });
    return session.url;
  } catch (err) {
    if (err instanceof AppError) throw err;
    console.error(`[payment] checkout for ${booking.reference} failed:`, err);
    throw new AppError(502, 'payment_unavailable', 'We could not open the payment page. Try again, or pay in the salon.');
  }
}

/** Marks the booking as paid. Safe to call more than once: Stripe may send the same event again. */
async function recordPayment(session: Stripe.Checkout.Session) {
  const bookingId = session.metadata?.bookingId;
  if (!bookingId || session.payment_status !== 'paid') return;
  const intent = typeof session.payment_intent === 'string' ? session.payment_intent : (session.payment_intent?.id ?? null);

  const { count } = await prisma.booking.updateMany({
    where: { id: bookingId, paymentStatus: 'UNPAID' },
    data: { paymentStatus: 'PAID', paymentMethod: 'ONLINE', paidAt: new Date(), stripeSessionId: session.id, stripePaymentIntentId: intent },
  });
  if (count) return;
  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing) console.error(`[payment] ${session.id} was paid for an unknown booking ${bookingId}`);
  else if (existing.stripePaymentIntentId !== intent) {
    console.error(`[payment] ${existing.reference} was paid twice (${existing.stripePaymentIntentId}, ${intent}). Refund one in Stripe.`);
  }
}

/** Asks Stripe directly, for when the client returns before the webhook arrives */
export async function syncPayment(booking: FullBooking): Promise<FullBooking> {
  if (!stripe || booking.paymentStatus !== 'UNPAID' || !booking.stripeSessionId) return booking;
  try {
    await recordPayment(await stripe.checkout.sessions.retrieve(booking.stripeSessionId));
  } catch (err) {
    console.error(`[payment] could not check ${booking.reference}:`, err);
  }
  return prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: bookingInclude });
}

/** Closes an unfinished payment page so a cancelled booking can't be paid */
export async function closeCheckout(booking: { paymentStatus: string; stripeSessionId: string | null }) {
  if (!stripe || booking.paymentStatus !== 'UNPAID' || !booking.stripeSessionId) return;
  const session = await stripe.checkout.sessions.retrieve(booking.stripeSessionId);
  if (session.status === 'open') await stripe.checkout.sessions.expire(session.id);
}

export async function handleWebhook(rawBody: Buffer, signature: string | undefined) {
  const api = client();
  if (!config.STRIPE_WEBHOOK_SECRET) throw new AppError(503, 'webhook_not_configured', 'STRIPE_WEBHOOK_SECRET is empty');
  let event: Stripe.Event;
  try {
    event = api.webhooks.constructEvent(rawBody, signature ?? '', config.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw new AppError(400, 'bad_signature', 'Invalid Stripe signature');
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    await recordPayment(event.data.object);
  } else if (event.type === 'charge.refunded' && event.data.object.refunded) {
    const intent = event.data.object.payment_intent;
    const intentId = typeof intent === 'string' ? intent : intent?.id;
    if (intentId) {
      await prisma.booking.updateMany({ where: { stripePaymentIntentId: intentId }, data: { paymentStatus: 'REFUNDED' } });
    }
  }
}
