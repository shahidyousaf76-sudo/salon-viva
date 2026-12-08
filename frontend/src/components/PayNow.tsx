import { useState } from 'react';
import { api } from '../api';

/** Opens the secure Stripe payment page for a booking that isn't paid yet */
export function PayNow({ token, label }: { token: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      window.location.assign(await api.checkout(token));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pay-now">
      <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={pay}>
        {busy ? 'Opening payment…' : label}
      </button>
      {error && (
        <div className="error-box" role="alert">
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
