import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { formatDay, kr, paymentLabel } from '../format';
import type { Booking, Salon } from '../types';
import { useLoad } from '../useLoad';
import { DateTimePicker } from './DateTimePicker';
import { PayNow } from './PayNow';
import { ErrorBox, Loading } from './Status';

type Mode = 'view' | 'move' | 'confirm-move' | 'confirm-cancel';

const STATUS_LABEL: Record<Booking['status'], string> = {
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'Missed',
};

/** The page behind the "change or cancel" link in the confirmation SMS and email. */
export function ManageBooking({ token, salon }: { token: string; salon: Salon }) {
  // Stripe sends the client back here with ?payment=success or ?payment=cancelled
  const [returned] = useState(() => new URLSearchParams(window.location.search).get('payment'));
  useEffect(() => {
    if (returned) window.history.replaceState(null, '', window.location.pathname);
  }, [returned]);

  const loaded = useLoad(async () => {
    if (returned === 'success') await api.checkPayment(token).catch(() => null);
    return api.getBooking(token);
  }, token);
  const [booking, setBooking] = useState<Booking | null>(null);
  // "Cancel booking" links here with ?cancel
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.search).has('cancel') ? 'confirm-cancel' : 'view'));
  const [newSlot, setNewSlot] = useState<{ date: string; time: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loaded.error) {
    const missing = loaded.error instanceof ApiError && loaded.error.status === 404;
    return missing ? (
      <div className="card narrow">
        <h2>We couldn't find that booking</h2>
        <p className="lead">The link may be incomplete. Please use the link from your SMS or email, or call the salon.</p>
        <a className="btn btn-primary" href="/book">Book a new visit</a>
      </div>
    ) : (
      <ErrorBox error={loaded.error} onRetry={loaded.retry} />
    );
  }
  if (!loaded.data) return <Loading label="Finding your booking…" />;

  const b = booking ?? loaded.data.booking;
  const canChange = b.status === 'CONFIRMED' && loaded.data.canChangeOnline;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      if (e instanceof ApiError && e.code === 'slot_taken') setMode('move');
    } finally {
      setBusy(false);
    }
  }

  const move = () =>
    run(async () => {
      if (!newSlot) return;
      const res = await api.moveBooking(token, newSlot.date, newSlot.time);
      setBooking(res.booking);
      setMessage(`Done! Your appointment is now ${formatDay(res.booking.date)} at ${res.booking.start}.`);
      setMode('view');
      setNewSlot(null);
    });

  const cancel = () =>
    run(async () => {
      const res = await api.cancelBooking(token);
      setBooking(res.booking);
      setMessage(res.message || 'Your appointment is cancelled.');
      setMode('view');
    });

  return (
    <div className="manage">
      <div className="card">
        <div className="manage-head">
          <h2>Your appointment</h2>
          <span className={`badge badge-${b.status.toLowerCase()}`}>{STATUS_LABEL[b.status]}</span>
        </div>

        {message && (
          <div className="notice notice-ok" role="status">
            {message}
          </div>
        )}

        {!message && returned === 'success' && b.status === 'CONFIRMED' && (
          <div className={`notice ${b.paymentStatus === 'PAID' ? 'notice-ok' : ''}`} role="status">
            {b.paymentStatus === 'PAID'
              ? 'Thank you! Your payment is received.'
              : "We haven't received confirmation of your payment yet. Please refresh in a minute before paying again."}
          </div>
        )}
        {!message && returned === 'cancelled' && b.paymentStatus === 'UNPAID' && b.status === 'CONFIRMED' && (
          <div className="notice" role="status">
            You haven't paid. Your time is still booked: pay below, or at the shop.
          </div>
        )}

        <dl className="booking-facts">
          <dt>When</dt>
          <dd>
            {formatDay(b.date)}, {b.start}–{b.end}
          </dd>
          <dt>Stylist</dt>
          <dd>{b.stylist.name}</dd>
          <dt>Treatment</dt>
          <dd>{b.services.map((s) => s.name).join(', ')}</dd>
          <dt>Price</dt>
          <dd>{kr(b.totalPrice)}</dd>
          <dt>Payment</dt>
          <dd>{paymentLabel(b)}</dd>
          <dt>Name</dt>
          <dd>{b.client.name}</dd>
          <dt>Reference</dt>
          <dd className="mono">{b.reference}</dd>
        </dl>

        {error && (
          <div className="error-box" role="alert">
            <p>{error}</p>
          </div>
        )}

        {salon.onlinePayment && b.status === 'CONFIRMED' && b.paymentMethod === 'ONLINE' && b.paymentStatus === 'UNPAID' && (
          <PayNow token={token} label={`Pay now (${kr(b.totalPrice)})`} />
        )}

        {b.status === 'CONFIRMED' && !loaded.data.canChangeOnline && (
          <p className="notice">
            Online changes close {loaded.data.freeCancelHours} hours before your appointment.
            {salon.phone ? ` Please call us on ${salon.phone}.` : ' Please call the salon.'}
          </p>
        )}

        {canChange && mode === 'view' && (
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => setMode('move')}>
              Change time
            </button>
            <button type="button" className="btn btn-ghost btn-danger" onClick={() => setMode('confirm-cancel')}>
              Cancel booking
            </button>
          </div>
        )}

        {canChange && mode === 'confirm-cancel' && (
          <div className="confirm-box">
            <p>Cancel your booking on {formatDay(b.date)} at {b.start}?</p>
            <div className="actions">
              <button type="button" className="btn btn-danger-solid" disabled={busy} onClick={cancel}>
                {busy ? 'Cancelling…' : 'Yes, cancel it'}
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setMode('view')}>
                Keep it
              </button>
            </div>
          </div>
        )}

        {mode === 'confirm-move' && newSlot && (
          <div className="confirm-box">
            <p>
              Move to <strong>{formatDay(newSlot.date)} at {newSlot.time}</strong> with {b.stylist.name}?
            </p>
            <div className="actions">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={move}>
                {busy ? 'Moving…' : 'Yes, move it'}
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setMode('move')}>
                Pick another time
              </button>
            </div>
          </div>
        )}
      </div>

      {mode === 'move' && (
        <div className="card">
          <div className="manage-head">
            <h2>Choose a new time</h2>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('view')}>
              Back
            </button>
          </div>
          <p className="lead">Free times with {b.stylist.name} for the same treatment.</p>
          <DateTimePicker
            salon={salon}
            serviceIds={b.services.map((s) => s.id)}
            stylistId={b.stylist.id}
            selected={newSlot}
            onPick={(date, time) => {
              setNewSlot({ date, time });
              setError(null);
              setMode('confirm-move');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
      )}

      <p className="muted center">
        <a href="/my-bookings">My bookings</a> · <a href="/book">Book another visit</a>
      </p>
    </div>
  );
}
