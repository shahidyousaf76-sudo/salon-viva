import { ShoppingBag } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { duration, kr } from '../format';
import type { Service } from '../types';

const STORAGE_KEY = 'salon-viva-cart';

/** The cart survives a page refresh. Storage can be blocked, so it is only a convenience. */
export function readCart(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCart(serviceIds: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serviceIds));
  } catch {
    // not saved; the cart still works until the page is closed
  }
}

export function CartButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      className="cart-button"
      aria-haspopup="dialog"
      aria-label={`Shopping cart, ${count} ${count === 1 ? 'treatment' : 'treatments'}`}
      onClick={onClick}
    >
      <ShoppingBag className="cart-icon" strokeWidth={1.5} aria-hidden="true" />
      <span className="cart-button-label">Cart</span>
      {count > 0 && <span className="cart-count">{count}</span>}
    </button>
  );
}

interface CartDrawerProps {
  services: Service[];
  onRemove: (id: string) => void;
  onCheckout: () => void;
  onAddMore: () => void;
  onClose: () => void;
}

export function CartDrawer({ services, onRemove, onCheckout, onAddMore, onClose }: CartDrawerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal(); // keeps focus inside and closes on Escape
    return () => dialog?.close();
  }, []);

  const total = services.reduce((sum, s) => sum + s.price, 0);
  const minutes = services.reduce((sum, s) => sum + s.durationMin, 0);

  return (
    <dialog
      ref={ref}
      className="cart"
      aria-labelledby="cart-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="cart-inner">
        <header className="cart-head">
          <h2 id="cart-title">Shopping cart</h2>
          <button type="button" className="btn btn-icon" aria-label="Close cart" onClick={onClose}>
            ×
          </button>
        </header>

        {services.length === 0 ? (
          <div className="cart-empty">
            <ShoppingBag className="cart-icon" strokeWidth={1.5} aria-hidden="true" />
            <p>Your cart is empty.</p>
            <button type="button" className="btn btn-primary" onClick={onAddMore}>
              See treatments
            </button>
          </div>
        ) : (
          <>
            <ul className="cart-list">
              {services.map((s) => (
                <li key={s.id}>
                  <span className="service-text">
                    <span className="service-name">{s.name}</span>
                    <span className="service-desc">{duration(s.durationMin)}</span>
                  </span>
                  <span className="price">{kr(s.price)}</span>
                  <button type="button" className="cart-remove" aria-label={`Remove ${s.name}`} onClick={() => onRemove(s.id)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <footer className="cart-foot">
              <div className="summary-total">
                <span>Total · {duration(minutes)}</span>
                <span>{kr(total)}</span>
              </div>
              <button type="button" className="btn btn-primary btn-block" onClick={onCheckout}>
                Checkout
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={onAddMore}>
                Add more treatments
              </button>
            </footer>
          </>
        )}
      </div>
    </dialog>
  );
}
