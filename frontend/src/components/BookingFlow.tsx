import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api, ApiError } from '../api';
import { duration, formatDay, kr, paymentLabel } from '../format';
import { photo, slug } from '../photos';
import { readSession, readSignInReturn, saveDraft, saveSession, takeDraft, type Session } from '../session';
import { MAX_SERVICES, useSite } from '../site';
import type { Booking, Category, PaymentMethod, Salon, Service, Stylist } from '../types';
import { useTitle } from '../useTitle';
import { DayPicker, SlotPicker } from './DateTimePicker';
import { DemoPayment } from './DemoPayment';
import { DetailsForm, detailsErrors, EMPTY_DETAILS } from './DetailsForm';
import { PaymentStep } from './PaymentStep';
import { PayNow } from './PayNow';
import { SignIn } from './SignIn';
import { ErrorBox, Loading } from './Status';

type Step = 'services' | 'stylist' | 'date' | 'time' | 'details' | 'payment' | 'review' | 'done';
const STEPS: { id: Step; label: string }[] = [
  { id: 'services', label: 'Service' },
  { id: 'stylist', label: 'Stylist' },
  { id: 'date', label: 'Date' },
  { id: 'time', label: 'Time' },
  { id: 'details', label: 'Details' },
  { id: 'payment', label: 'Payment' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Confirmation' },
];

/** What other pages can ask for when they link here */
interface Request {
  step?: 'services' | 'stylist';
  stylistId?: string;
  notice?: string;
}

// API field paths → the input they belong to
const FIELD_OF: Record<string, string> = { client: 'name' };

export function BookingFlow({ salon }: { salon: Salon }) {
  useTitle('Book appointment');
  const { catalog, team, services: allServices, cart, setCart, toggleCart } = useSite();
  const location = useLocation();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>('services');
  const [stylistId, setStylistId] = useState('any');
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const slot = date && time ? { date, time } : null;
  const [session, setSession] = useState(readSession);
  const [returned, setReturned] = useState(() => readSignInReturn(window.location.hash));
  const [details, setDetails] = useState({ ...EMPTY_DETAILS, name: session?.name ?? '', phone: session?.phone ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState<PaymentMethod>('IN_SHOP');
  const [paymentSeen, setPaymentSeen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false); // state updates too late to stop a double click
  const [payNotice, setPayNotice] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoPaid, setDemoPaid] = useState<string | null>(null);
  const [done, setDone] = useState<{ booking: Booking; manageToken: string } | null>(null);

  const services = cart.flatMap((id) => allServices.find((s) => s.id === id) ?? []);
  const total = services.reduce((sum, s) => sum + s.price, 0);
  // While developing without a Stripe key, Pay now opens a simulated payment instead
  const demoPay = import.meta.env.DEV && !salon.onlinePayment;
  const canPayOnline = (salon.onlinePayment || demoPay) && total > 0;
  const method: PaymentMethod = canPayOnline ? payment : 'IN_SHOP';

  // Only stylists who offer every chosen service
  const eligible = (team.data ?? []).filter((s) => cart.every((id) => s.serviceIds.includes(id)));
  const stylist = team.data?.find((s) => s.id === stylistId);

  function goTo(target: Step) {
    setNotice(null);
    setFormError(null);
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function signedIn(next: Session | null) {
    setSession(next);
    setReturned(null); // its code is used
    saveSession(next);
    // A verified number replaces whatever was typed, and leaves with its owner
    setDetails((d) => ({ ...d, name: d.name || (next?.name ?? ''), phone: next?.phone ?? (session?.phone ? '' : d.phone) }));
  }

  // Back from Google or Facebook: pick up the booking where it was left
  const [draft] = useState(() => (returned ? takeDraft() : null));
  useEffect(() => {
    if (!returned) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (draft?.date && draft.time) {
      setStylistId(draft.stylistId);
      setDate(draft.date);
      setTime(draft.time);
      setStep('details');
    }
  }, [returned, draft]);

  // "Book now", "Book with …" and the cart lead here, also while this page is already open
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (handled.current === location.key) return;
    handled.current = location.key;
    const request = (location.state ?? {}) as Request;
    if (done) {
      setDone(null);
      setDate(null);
      setTime(null);
      setStylistId('any');
      setPayment('IN_SHOP');
      setPaymentSeen(false);
      setPayNotice(null);
      setDemoPaid(null);
      setStep('services');
    }
    if (request.stylistId) {
      setStylistId(request.stylistId);
      setTime(null);
      setStep(cart.length ? 'date' : 'services');
    } else if (request.step === 'services') setStep('services');
    else if (request.step === 'stylist' && cart.length) setStep((now) => (now === 'services' ? 'stylist' : now));
    setNotice(request.notice ?? null);
  }, [location, cart.length, done]);

  // A different visit needs a new time
  const cartKey = cart.join();
  const lastCart = useRef(cartKey);
  useEffect(() => {
    if (lastCart.current === cartKey) return;
    lastCart.current = cartKey;
    setTime(null);
    if (!cartKey) setStep('services');
    else if (step === 'time' || step === 'details' || step === 'payment' || step === 'review') {
      setStep('date');
      setNotice('Your cart changed. Please choose a date and time again.');
    }
  }, [cartKey, step]);

  // The chosen stylist must exist and offer everything in the cart
  useEffect(() => {
    if (!team.data || stylistId === 'any') return;
    const chosen = team.data.find((s) => s.id === stylistId);
    if (chosen && cart.every((id) => chosen.serviceIds.includes(id))) return;
    setStylistId('any');
    setTime(null);
    if (step !== 'services') setStep('stylist');
    if (chosen) setNotice(`${chosen.name} doesn't offer everything in your cart. You can choose someone else.`);
  }, [team.data, stylistId, cart, step]);

  async function book(demoMethod?: string) {
    if (inFlight.current || !slot || !session) return;
    inFlight.current = true;
    setSending(true);
    setFormError(null);
    try {
      const result = await api.book({
        serviceIds: cart,
        stylistId,
        ...slot,
        client: {
          name: details.name.trim(),
          phone: details.phone.trim(),
          marketingConsent: details.marketing,
        },
        notes: details.notes.trim(),
        paymentMethod: demoPay ? 'IN_SHOP' : method, // a simulated payment pays nothing
        privacyConsent: true,
      }, session.token);
      // Show the booking before leaving for payment, so going back can't book twice
      setDone(result);
      setDemoPaid(demoMethod ?? null);
      setCart([]);
      setDate(null);
      setTime(null);
      setDetails({ ...EMPTY_DETAILS, name: session.name, phone: session.phone ?? '' });
      window.scrollTo({ top: 0 });
      if (method === 'ONLINE' && !demoPay) {
        setPayNotice('Opening the secure payment page… If nothing happens, press Pay now.');
        try {
          window.location.assign(await api.checkout(result.manageToken));
        } catch (e) {
          setPayNotice(e instanceof Error ? e.message : "We couldn't open the payment page.");
        }
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'slot_taken') {
        setTime(null);
        goTo('time');
        setNotice(e.message);
      } else if (e instanceof ApiError && e.code === 'sign_in_required') {
        signedIn(null);
        goTo('details');
        setNotice('Please sign in again to finish your booking.');
      } else if (e instanceof ApiError && e.code === 'invalid_phone') {
        goTo('details');
        setErrors({ phone: e.message });
      } else if (e instanceof ApiError && Object.keys(e.fieldErrors).length) {
        goTo('details');
        setErrors(Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [FIELD_OF[k] ?? k, v[0]])));
        setNotice(Object.values(e.fieldErrors)[0]?.[0] ?? e.message);
      } else {
        setFormError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      }
    } finally {
      inFlight.current = false;
      setSending(false);
      setDemoOpen(false);
    }
  }

  if (done) {
    return (
      <div className="flow">
        <Steps current="done" />
        <Confirmation salon={salon} {...done} payNotice={payNotice} demoPaid={demoPaid} onAgain={() => navigate('/book', { state: { step: 'services' } })} />
      </div>
    );
  }
  if (catalog.error) return <ErrorBox error={catalog.error} onRetry={catalog.retry} />;
  if (!catalog.data) return <Loading label="Loading the price list…" />;

  const detailsOk = session !== null && Object.keys(detailsErrors(details)).length === 0;
  const canReach: Record<Step, boolean> = {
    services: true,
    stylist: cart.length > 0,
    date: cart.length > 0,
    time: cart.length > 0 && date !== null,
    details: slot !== null,
    payment: slot !== null && detailsOk,
    review: slot !== null && detailsOk && paymentSeen,
    done: false,
  };

  return (
    <div className="flow">
      <h1 className="sr-only">Book appointment</h1>
      <Steps current={step} canReach={canReach} onGo={goTo} />

      <div className="flow-body">
        <section className="flow-main">
          {step !== 'services' && (
            <button type="button" className="back-link" onClick={() => goTo(STEPS[STEPS.findIndex((s) => s.id === step) - 1].id)}>
              <ArrowLeft size={16} strokeWidth={1.6} aria-hidden="true" /> Back
            </button>
          )}
          {notice && (
            <div className="notice" role="alert">
              {notice}
            </div>
          )}

          {step === 'services' && <ServiceStep categories={catalog.data} selected={cart} onToggle={toggleCart} />}

          {step === 'stylist' &&
            (team.error ? (
              <ErrorBox error={team.error} onRetry={team.retry} />
            ) : !team.data ? (
              <Loading />
            ) : (
              <StylistStep
                stylists={eligible}
                selected={stylistId}
                onChoose={(id) => {
                  if (id !== stylistId) setTime(null);
                  setStylistId(id);
                  goTo('date');
                }}
              />
            ))}

          {step === 'date' && (
            <>
              <h2>Choose a date</h2>
              <p className="lead">
                {stylist ? `Days with free times with ${stylist.name}.` : 'Days with free times with any stylist.'} Your visit takes about{' '}
                {duration(services.reduce((m, s) => m + s.durationMin, 0))}.
              </p>
              <DayPicker
                salon={salon}
                serviceIds={cart}
                stylistId={stylistId}
                date={date}
                onDate={(d) => {
                  if (d !== date) setTime(null);
                  setDate(d);
                  goTo('time');
                }}
              />
            </>
          )}

          {step === 'time' && date && (
            <>
              <h2>Choose a time</h2>
              <p className="lead">
                {formatDay(date)}, {stylist ? `with ${stylist.name}` : 'with any stylist'}.
              </p>
              <SlotPicker
                serviceIds={cart}
                stylistId={stylistId}
                date={date}
                selected={slot}
                onPick={(_, t) => {
                  setTime(t);
                  goTo('details');
                }}
              />
            </>
          )}

          {step === 'details' && !session && (
            <SignIn key={returned ? 'returned' : 'new'} returned={returned} onLeave={() => saveDraft({ stylistId, date, time })} onSignedIn={signedIn} />
          )}
          {step === 'details' && session && (
            <DetailsForm
              verified={session}
              onSignOut={() => signedIn(null)}
              value={details}
              errors={errors}
              onChange={setDetails}
              onErrors={setErrors}
              onDone={() => goTo('payment')}
            />
          )}

          {step === 'payment' && (
            <PaymentStep
              total={total}
              canPayOnline={canPayOnline}
              demo={demoPay}
              value={method}
              onChange={setPayment}
              onDone={() => {
                setPaymentSeen(true);
                goTo('review');
              }}
            />
          )}

          {step === 'review' && slot && (
            <>
              <h2>Confirm your booking?</h2>
              <p className="lead">Your time is not booked until you confirm.</p>
              <dl className="card">
                <ReviewRow label="Treatment" onEdit={() => goTo('services')}>
                  {services.map((s) => s.name).join(', ')}
                </ReviewRow>
                <ReviewRow label="Stylist" onEdit={() => goTo('stylist')}>
                  {stylist?.name ?? 'No preference'}
                </ReviewRow>
                <ReviewRow label="Date" onEdit={() => goTo('date')}>
                  {formatDay(slot.date)}
                </ReviewRow>
                <ReviewRow label="Time" onEdit={() => goTo('time')}>
                  {slot.time}
                </ReviewRow>
                <ReviewRow label="Details" onEdit={() => goTo('details')}>
                  {details.name}, {details.phone}
                  {session?.email && `, ${session.email}`}
                </ReviewRow>
                <ReviewRow label="Payment" onEdit={() => goTo('payment')}>
                  {method === 'ONLINE' ? `Pay ${kr(total)} now` : `Pay ${kr(total)} at shop`}
                </ReviewRow>
              </dl>
              {formError && (
                <div className="error-box" role="alert">
                  <p>{formError}</p>
                </div>
              )}
              <button type="button" className="btn btn-primary mt-6 px-8 py-4" disabled={sending} onClick={() => (demoPay && method === 'ONLINE' ? setDemoOpen(true) : void book())}>
                {sending ? 'Booking…' : method === 'ONLINE' ? `Book and pay ${kr(total)}` : 'Yes, book it'}
              </button>
              {import.meta.env.DEV && demoOpen && <DemoPayment total={total} onPaid={book} onCancel={() => setDemoOpen(false)} />}
            </>
          )}
        </section>

        <Summary
          services={services}
          stylist={stylist}
          slot={slot}
          payNote={
            step === 'payment' || step === 'review'
              ? method === 'ONLINE' ? 'You chose to pay now.' : 'Pay at the shop after your visit.'
              : canPayOnline ? 'Pay now or at the shop.' : 'Pay at the shop after your visit.'
          }
          onRemove={toggleCart}
          action={
            step === 'services'
              ? { label: 'Continue', disabled: cart.length === 0, onClick: () => goTo(stylistId === 'any' ? 'stylist' : 'date') }
              : undefined
          }
        />
      </div>
    </div>
  );
}

function Steps({ current, canReach, onGo }: { current: Step; canReach?: Record<Step, boolean>; onGo?: (step: Step) => void }) {
  const index = STEPS.findIndex((s) => s.id === current);
  return (
    <>
      {/* Phones and tablets have room for one name only */}
      <p className="step-now">
        Step {index + 1} of {STEPS.length}: <strong>{STEPS[index].label}</strong>
      </p>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.id} className={i === index ? 'is-current' : i < index ? 'is-done' : ''}>
            <button
              type="button"
              aria-label={`Step ${i + 1}: ${s.label}`}
              aria-current={i === index ? 'step' : undefined}
              disabled={!canReach?.[s.id] || i === index}
              onClick={() => onGo?.(s.id)}
            >
              <span className="step-num">{i + 1}</span>
              <span className="step-label">{s.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function ReviewRow({ label, children, onEdit }: { label: string; children: ReactNode; onEdit: () => void }) {
  return (
    <div className="grid grid-cols-[6rem_1fr_auto] items-baseline gap-3 border-b border-line py-3.5 last:border-0">
      <dt className="text-stone">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{children}</dd>
      <dd>
        <button type="button" className="cart-remove" aria-label={`Change ${label.toLowerCase()}`} onClick={onEdit}>
          Change
        </button>
      </dd>
    </div>
  );
}

function ServiceStep({ categories, selected, onToggle }: { categories: Category[]; selected: string[]; onToggle: (id: string) => void }) {
  const full = selected.length >= MAX_SERVICES;
  return (
    <>
      <h2>What would you like?</h2>
      <p className="lead">Choose one or more treatments. You can book up to {MAX_SERVICES} in one visit.</p>
      {categories.map((c) => (
        <div key={c.id} className="category">
          <h3>{c.name}</h3>
          <ul className="service-list">
            {c.services.map((s) => {
              const on = selected.includes(s.id);
              return (
                <li key={s.id}>
                  <label className={`service ${on ? 'is-selected' : ''}`}>
                    <input type="checkbox" checked={on} disabled={!on && full} onChange={() => onToggle(s.id)} />
                    <span className="service-text">
                      <span className="service-name">{s.name}</span>
                      {s.description && <span className="service-desc">{s.description}</span>}
                    </span>
                    <span className="service-meta">
                      <span className="price">{kr(s.price)}</span>
                      <span className="muted">{duration(s.durationMin)}</span>
                      <span className="cart-tag">{on ? '✓ In cart' : 'Add to cart'}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );
}

function StylistStep({ stylists, selected, onChoose }: { stylists: Stylist[]; selected: string; onChoose: (id: string) => void }) {
  return (
    <>
      <h2>Who would you like?</h2>
      <p className="lead">Pick a favourite, or let us find the first free stylist.</p>
      <div className="stylist-grid">
        <button type="button" className={`stylist ${selected === 'any' ? 'is-selected' : ''}`} onClick={() => onChoose('any')}>
          <span className="avatar avatar-any" aria-hidden="true">✶</span>
          <span className="stylist-name">No preference</span>
          <span className="muted">Most free times</span>
        </button>
        {stylists.map((s) => (
          <button key={s.id} type="button" className={`stylist ${selected === s.id ? 'is-selected' : ''}`} onClick={() => onChoose(s.id)}>
            {photo(`stylists/${slug(s.name)}`) ?? s.photoUrl ? (
              <img className="avatar" src={photo(`stylists/${slug(s.name)}`) ?? s.photoUrl ?? ''} alt="" />
            ) : (
              <span className="avatar" aria-hidden="true">{s.name.charAt(0)}</span>
            )}
            <span className="stylist-name">{s.name}</span>
            {s.title && <span className="stylist-title">{s.title}</span>}
            {s.bio && <span className="muted stylist-bio">{s.bio}</span>}
          </button>
        ))}
      </div>
      {stylists.length === 0 && (
        <p className="muted">No single stylist offers all of these together, but we'll still find you a time.</p>
      )}
    </>
  );
}

interface SummaryProps {
  services: Service[];
  stylist?: Stylist;
  slot: { date: string; time: string } | null;
  payNote: string;
  onRemove: (id: string) => void;
  action?: { label: string; disabled: boolean; onClick: () => void };
}

function Summary({ services, stylist, slot, payNote, onRemove, action }: SummaryProps) {
  const total = services.reduce((sum, s) => sum + s.price, 0);
  const minutes = services.reduce((sum, s) => sum + s.durationMin, 0);
  return (
    <aside className={`summary ${action ? 'has-action' : ''}`} aria-label="Your cart">
      <h2 className="summary-title">Your cart</h2>
      {/* Phones show only this line and the total, as a bar at the bottom of the screen */}
      {services.length > 0 && (
        <p className="summary-mini">
          {services.length === 1 ? services[0].name : `${services.length} treatments`} · {duration(minutes)}
          {slot && ` · ${formatDay(slot.date, { weekday: 'short', day: 'numeric', month: 'short' })} ${slot.time}`}
        </p>
      )}
      {services.length === 0 ? (
        <p className="muted">Your cart is empty.</p>
      ) : (
        <>
          <ul className="summary-list">
            {services.map((s) => (
              <li key={s.id}>
                <span>
                  {s.name}{' '}
                  <button type="button" className="cart-remove" aria-label={`Remove ${s.name}`} onClick={() => onRemove(s.id)}>
                    Remove
                  </button>
                </span>
                <span>{kr(s.price)}</span>
              </li>
            ))}
          </ul>
          <dl className="summary-facts">
            <dt>Stylist</dt>
            <dd>{stylist?.name ?? 'No preference'}</dd>
            {slot && (
              <>
                <dt>When</dt>
                <dd>
                  {formatDay(slot.date, { weekday: 'short', day: 'numeric', month: 'short' })} at {slot.time}
                </dd>
              </>
            )}
            <dt>Duration</dt>
            <dd>{duration(minutes)}</dd>
          </dl>
          <div className="summary-total">
            <span>Total</span>
            <span>{kr(total)}</span>
          </div>
        </>
      )}
      {action && (
        <button type="button" className="btn btn-primary btn-block" disabled={action.disabled} onClick={action.onClick}>
          {action.label}
        </button>
      )}
      <p className="summary-note muted">{payNote}</p>
    </aside>
  );
}

function Confirmation({ salon, booking, manageToken, payNotice, demoPaid, onAgain }: { salon: Salon; booking: Booking; manageToken: string; payNotice: string | null; demoPaid: string | null; onAgain: () => void }) {
  const toPay = booking.paymentMethod === 'ONLINE' && booking.paymentStatus === 'UNPAID';
  const canCancel = new Date(booking.startsAt).getTime() - Date.now() >= salon.freeCancelHours * 3_600_000;
  return (
    <div className="card confirmation">
      <div className="check" aria-hidden="true">✓</div>
      <h2>You're booked, {booking.client.name.split(' ')[0]}!</h2>
      <p className="lead">We've sent a confirmation by SMS. See you soon at {salon.name}.</p>
      <dl className="booking-facts">
        <dt>When</dt>
        <dd>
          {formatDay(booking.date)}, {booking.start}–{booking.end}
        </dd>
        <dt>Stylist</dt>
        <dd>{booking.stylist.name}</dd>
        <dt>Treatment</dt>
        <dd>{booking.services.map((s) => s.name).join(', ')}</dd>
        <dt>Price</dt>
        <dd>{kr(booking.totalPrice)}</dd>
        <dt>Payment</dt>
        <dd>{paymentLabel(booking)}</dd>
        <dt>Reference</dt>
        <dd className="mono">{booking.reference}</dd>
      </dl>
      {import.meta.env.DEV && demoPaid && (
        <div className="notice" role="status">
          <strong>DEMO:</strong> {demoPaid} payment simulated. No money was taken, so this booking is saved as Pay at shop.
        </div>
      )}
      {toPay && (
        <>
          {payNotice && (
            <div className="notice" role="status">
              {payNotice}
            </div>
          )}
          <PayNow token={manageToken} label={`Pay now (${kr(booking.totalPrice)})`} />
          <p className="muted">Your time is booked. If you don't pay now, you can pay at the shop.</p>
        </>
      )}
      <p className="muted">
        {canCancel
          ? `Need to change or cancel? You can do it online until ${salon.freeCancelHours} hours before.`
          : `Need to change or cancel? Please call us${salon.phone ? ` on ${salon.phone}` : ''}.`}
      </p>
      <div className="actions">
        <a className={`btn ${toPay ? 'btn-ghost' : 'btn-primary'}`} href={`/booking/${encodeURIComponent(manageToken)}`}>
          Manage booking
        </a>
        {canCancel && (
          <a className="btn btn-ghost btn-danger" href={`/booking/${encodeURIComponent(manageToken)}?cancel`}>
            Cancel booking
          </a>
        )}
        <button type="button" className="btn btn-ghost" onClick={onAgain}>
          Book another visit
        </button>
      </div>
    </div>
  );
}
