import type { FormEvent, ReactNode } from 'react';

export interface DetailsValue {
  name: string;
  phone: string;
  notes: string;
  privacy: boolean;
  marketing: boolean;
}

export const EMPTY_DETAILS: DetailsValue = { name: '', phone: '', notes: '', privacy: false, marketing: false };

export function detailsErrors(form: DetailsValue) {
  const errors: Record<string, string> = {};
  if (form.name.trim().length < 2) errors.name = 'Enter your name';
  if (form.phone.replace(/\D/g, '').length < 8) errors.phone = 'Enter a phone number';
  if (!form.privacy) errors.privacyConsent = 'Please accept the privacy notice';
  return errors;
}

interface Props {
  value: DetailsValue;
  /** The email or phone number they proved they own */
  verified: { email: string | null; phone: string | null };
  errors: Record<string, string>;
  onSignOut: () => void;
  onChange: (value: DetailsValue) => void;
  onErrors: (errors: Record<string, string>) => void;
  onDone: () => void;
}

export function DetailsForm({ value, verified, errors, onSignOut, onChange, onErrors, onDone }: Props) {
  const set = (field: keyof DetailsValue) => (e: { target: HTMLInputElement | HTMLTextAreaElement }) =>
    onChange({ ...value, [field]: e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = detailsErrors(value);
    onErrors(found);
    if (!Object.keys(found).length) onDone();
  }

  return (
    <form className="details" onSubmit={submit} noValidate>
      <h2>Your details</h2>
      <p className="lead">We'll text you a confirmation and a reminder the day before.</p>

      <div className="notice notice-ok flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words">✓ Verified: {verified.email ?? verified.phone}</span>
        <button type="button" className="cart-remove" onClick={onSignOut}>
          Sign in another way
        </button>
      </div>

      <Field id="name" label="Full name" error={errors.name}>
        <input id="name" autoComplete="name" value={value.name} onChange={set('name')} aria-invalid={!!errors.name} />
      </Field>
      {!verified.phone && (
        <Field id="phone" label="Mobile number" error={errors.phone}>
          <input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="20 12 34 56" value={value.phone} onChange={set('phone')} aria-invalid={!!errors.phone} />
        </Field>
      )}
      <Field id="notes" label="Anything we should know?" hint="Optional" error={errors.notes}>
        <textarea id="notes" rows={3} maxLength={1000} placeholder="E.g. shoulder length, want it shorter" value={value.notes} onChange={set('notes')} />
      </Field>

      <label className={`check-row ${errors.privacyConsent ? 'has-error' : ''}`}>
        <input type="checkbox" checked={value.privacy} onChange={set('privacy')} />
        <span>I agree that Salon Viva stores my details to manage my booking.</span>
      </label>
      {errors.privacyConsent && <p className="field-error">{errors.privacyConsent}</p>}
      <label className="check-row">
        <input type="checkbox" checked={value.marketing} onChange={set('marketing')} />
        <span>Send me occasional offers and news.</span>
      </label>

      <button type="submit" className="btn btn-primary btn-block">
        Continue to payment
      </button>
    </form>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>
        {label} {hint && <span className="muted">({hint})</span>}
      </label>
      {children}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
