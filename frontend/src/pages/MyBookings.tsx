import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, ApiError } from '../api';
import { SignIn } from '../components/SignIn';
import { ErrorBox, Loading } from '../components/Status';
import { formatDay, kr, paymentLabel } from '../format';
import { readSession, readSignInReturn, returnToMyBookings, saveSession, type Session } from '../session';
import type { Booking, Salon } from '../types';
import { useLoad } from '../useLoad';
import { useTitle } from '../useTitle';

export function MyBookings({ salon }: { salon: Salon }) {
  useTitle('My bookings');
  const [session, setSession] = useState(readSession);
  const [returned, setReturned] = useState(() => readSignInReturn(window.location.hash));
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  function signedIn(next: Session | null) {
    saveSession(next);
    setSession(next);
    setReturned(null);
    setExpired(false);
  }

  return (
    <div className="shell py-10 md:py-14">
      {session ? (
        <List
          key={session.token}
          session={session}
          salon={salon}
          onSignOut={() => signedIn(null)}
          onExpired={() => {
            signedIn(null);
            setExpired(true);
          }}
        />
      ) : (
        <div className="manage">
          <div>
            <h1 className="mb-2 text-4xl font-light">My bookings</h1>
            <p className="text-stone">Sign in the same way as when you booked to see, change or cancel your bookings.</p>
          </div>
          {expired && <div className="notice" role="status">Please sign in again.</div>}
          <SignIn returned={returned} onLeave={returnToMyBookings} onSignedIn={signedIn} />
        </div>
      )}
    </div>
  );
}

function List({ session, salon, onSignOut, onExpired }: { session: Session; salon: Salon; onSignOut: () => void; onExpired: () => void }) {
  const loaded = useLoad(() => api.myBookings(session.token), session.token);
  const [message, setMessage] = useState<string | null>(null);
  const notice = useRef<HTMLDivElement>(null);
  const signedOut = loaded.error instanceof ApiError && loaded.error.status === 401;

  useEffect(() => {
    if (signedOut) onExpired();
  }, [signedOut, onExpired]);
  useEffect(() => {
    if (message) notice.current?.focus();
  }, [message]);

  if (signedOut) return null;
  return (
    <div className="manage">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="mb-2 text-4xl font-light">My bookings</h1>
          <p className="break-words text-stone">Signed in as {session.email ?? session.phone}</p>
        </div>
        <button type="button" className="cart-remove min-h-11" onClick={onSignOut}>
          Sign out
        </button>
      </div>

      {message && (
        <div className="notice notice-ok" role="status" tabIndex={-1} ref={notice}>
          {message}
        </div>
      )}

      {loaded.error ? (
        <ErrorBox error={loaded.error} onRetry={loaded.retry} />
      ) : !loaded.data ? (
        <Loading label="Finding your bookings…" />
      ) : loaded.data.bookings.length === 0 ? (
        <div className="card">
          <h2>No upcoming bookings</h2>
          <p className="lead">Booked in another way? Sign out and sign in the way you booked{salon.phone ? `, or call us on ${salon.phone}` : ''}.</p>
          <Link to="/book" className="btn btn-primary">
            Book appointment
          </Link>
        </div>
      ) : (
        loaded.data.bookings.map(({ booking, manageToken, canChangeOnline }) => (
          <BookingCard
            key={manageToken}
            booking={booking}
            manageToken={manageToken}
            canChange={canChangeOnline}
            salon={salon}
            onCancelled={(text) => {
              setMessage(`${formatDay(booking.date)} at ${booking.start}: ${text}`);
              loaded.retry();
            }}
            onStale={loaded.retry}
          />
        ))
      )}
    </div>
  );
}

interface CardProps {
  booking: Booking;
  manageToken: string;
  canChange: boolean;
  salon: Salon;
  onCancelled: (message: string) => void;
  /** Changed elsewhere, e.g. by the salon */
  onStale: () => void;
}

function BookingCard({ booking: b, manageToken, canChange, salon, onCancelled, onStale }: CardProps) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.cancelBooking(manageToken);
      onCancelled(res.message || 'Your booking is cancelled.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
      if (e instanceof ApiError && e.code === 'not_active') onStale();
    }
  }

  return (
    <article className="card">
      <h2 className="text-2xl">
        {formatDay(b.date)}, {b.start}–{b.end}
      </h2>
      <dl className="booking-facts">
        <dt>Treatment</dt>
        <dd>{b.services.map((s) => s.name).join(', ')}</dd>
        <dt>Stylist</dt>
        <dd className="capitalize">{b.stylist.name}</dd>
        <dt>Price</dt>
        <dd>{kr(b.totalPrice)}</dd>
        <dt>Payment</dt>
        <dd>{paymentLabel(b)}</dd>
        <dt>Reference</dt>
        <dd className="mono">{b.reference}</dd>
      </dl>

      {error && (
        <div className="error-box" role="alert">
          <p>{error}</p>
        </div>
      )}

      {!canChange ? (
        <p className="notice">
          Online changes close {salon.freeCancelHours} hours before your appointment.
          {salon.phone ? ` Please call us on ${salon.phone}.` : ' Please call the salon.'}
        </p>
      ) : asking ? (
        <div className="confirm-box">
          <p>
            Cancel your booking on {formatDay(b.date)} at {b.start}?
          </p>
          <div className="actions">
            <button type="button" className="btn btn-danger-solid" disabled={busy} onClick={cancel}>
              {busy ? 'Cancelling…' : 'Yes, cancel it'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} autoFocus onClick={() => setAsking(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <div className="actions">
          <a className="btn btn-ghost" href={`/booking/${encodeURIComponent(manageToken)}`}>
            Change time
          </a>
          <button type="button" className="btn btn-ghost btn-danger" onClick={() => setAsking(true)}>
            Cancel booking
          </button>
        </div>
      )}
    </article>
  );
}
