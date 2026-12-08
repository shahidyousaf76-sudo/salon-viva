import { Check, CreditCard, Store, type LucideIcon } from 'lucide-react';
import { content } from '../content';
import { kr } from '../format';
import type { PaymentMethod } from '../types';

interface Props {
  total: number;
  canPayOnline: boolean;
  /** The payment is only simulated */
  demo: boolean;
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  onDone: () => void;
}

export function PaymentStep({ total, canPayOnline, demo, value, onChange, onDone }: Props) {
  return (
    <>
      <h2>How would you like to pay?</h2>
      <p className="lead">Your total is {kr(total)}.</p>
      <fieldset className="pay-grid">
        <legend className="sr-only">Payment</legend>
        <PayCard
          icon={Store}
          title="Pay at shop"
          points={['Reserve appointment', 'Pay after receiving the service', 'No online payment required']}
          checked={value === 'IN_SHOP'}
          onChoose={() => onChange('IN_SHOP')}
        />
        <PayCard
          icon={CreditCard}
          title="Pay now"
          points={!canPayOnline ? ['Not available right now'] : import.meta.env.DEV && demo ? ['Demo: no money is taken', 'Card or MobilePay, simulated'] : [...content.payNowMethods, 'Secure payment page', `Pay ${kr(total)} today`]}
          checked={value === 'ONLINE'}
          disabled={!canPayOnline}
          onChoose={() => onChange('ONLINE')}
        />
      </fieldset>
      <button type="button" className="btn btn-primary mt-8 px-8 py-4" onClick={onDone}>
        Review booking
      </button>
    </>
  );
}

interface PayCardProps {
  icon: LucideIcon;
  title: string;
  points: string[];
  checked: boolean;
  disabled?: boolean;
  onChoose: () => void;
}

function PayCard({ icon: Icon, title, points, checked, disabled, onChoose }: PayCardProps) {
  return (
    <label className={`pay-card ${checked ? 'is-selected' : ''} ${disabled ? 'is-disabled' : ''}`}>
      <input type="radio" name="payment" checked={checked} disabled={disabled} onChange={onChoose} />
      <span className="pay-tick" aria-hidden="true">
        {checked && <Check size={15} strokeWidth={2.4} />}
      </span>
      <Icon size={28} strokeWidth={1.3} aria-hidden="true" />
      <span className="font-display text-2xl">{title}</span>
      <ul>
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </label>
  );
}
