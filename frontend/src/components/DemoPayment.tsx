import { CreditCard, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { kr } from '../format';

const METHODS = [
  { id: 'Card', label: 'Credit or debit card', Icon: CreditCard },
  { id: 'MobilePay', label: 'MobilePay', Icon: Smartphone },
];

interface Props {
  total: number;
  onPaid: (method: string) => Promise<void>;
  onCancel: () => void;
}

/** Development only: shows the Pay now flow before Stripe is connected. Takes no money and asks for no card details. */
export function DemoPayment({ total, onPaid, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [method, setMethod] = useState(METHODS[0].id);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  async function pay() {
    if (busy) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 1200));
    await onPaid(method);
  }

  return (
    <dialog
      ref={ref}
      className="demo-pay"
      aria-labelledby="demo-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
    >
      <p className="mb-4 bg-charcoal px-3 py-2 text-sm font-semibold text-ivory">DEMO: no money is taken</p>
      <h2 id="demo-title" className="mb-5 text-3xl">
        Pay {kr(total)}
      </h2>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="sr-only">Payment method</legend>
        {METHODS.map(({ id, label, Icon }) => (
          <label key={id} className={`service ${method === id ? 'is-selected' : ''}`}>
            <input type="radio" name="demo-method" checked={method === id} onChange={() => setMethod(id)} />
            <span className="service-text">{label}</span>
            <Icon size={22} strokeWidth={1.4} aria-hidden="true" />
          </label>
        ))}
      </fieldset>
      <p className="muted mt-4 text-sm">The booking is saved as Pay at shop, because nothing is paid.</p>
      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={pay}>
          {busy ? 'Processing…' : 'Simulate payment'}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={onCancel}>
          Go back
        </button>
      </div>
    </dialog>
  );
}
