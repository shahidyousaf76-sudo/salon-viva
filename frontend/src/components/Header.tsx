import { AnimatePresence, motion } from 'framer-motion';
import { CalendarCheck, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useSite } from '../site';
import { CartButton } from './Cart';

export const NAV = [
  { to: '/', label: 'Home' },
  { to: '/services', label: 'Services' },
  { to: '/stylists', label: 'Stylists' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function Header() {
  const { salon, cart, setCartOpen } = useSite();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const managing = pathname.startsWith('/booking/');

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ivory/95 backdrop-blur">
      <div className="shell flex h-[72px] items-center justify-between gap-4">
        <Link to="/" className="font-display text-[1.6rem] leading-none tracking-tight whitespace-nowrap">
          {salon.data?.name ?? 'Salon Viva'}
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-5 lg:flex xl:gap-7">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `border-b py-1 text-[0.95rem] transition-colors ${isActive ? 'border-charcoal' : 'border-transparent text-stone hover:text-charcoal'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {!managing && <CartButton count={cart.length} onClick={() => setCartOpen(true)} />}
          <Link to="/my-bookings" aria-label="My bookings" className="cart-button hidden sm:inline-flex">
            <CalendarCheck className="cart-icon" strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden whitespace-nowrap xl:inline">My bookings</span>
          </Link>
          <Link to="/book" className="btn btn-primary hidden whitespace-nowrap sm:inline-flex">
            Book appointment
          </Link>
          <button
            type="button"
            className="grid h-11 w-11 place-items-center lg:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={24} strokeWidth={1.5} /> : <Menu size={24} strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-menu"
            aria-label="Mobile"
            className="absolute inset-x-0 top-full overflow-hidden border-b border-line bg-ivory lg:hidden"
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="shell flex flex-col py-4">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/'} className="border-b border-line py-3 font-display text-2xl">
                  {n.label}
                </NavLink>
              ))}
              <NavLink to="/my-bookings" className="border-b border-line py-3 font-display text-2xl">
                My bookings
              </NavLink>
              <Link to="/book" className="btn btn-primary mt-5 mb-2">
                Book appointment
              </Link>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
