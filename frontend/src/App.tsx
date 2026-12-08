import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { Route, Routes, useLocation, useNavigate, useParams } from 'react-router';
import { BookingFlow } from './components/BookingFlow';
import { CartDrawer } from './components/Cart';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { ManageBooking } from './components/ManageBooking';
import { ErrorBox, Loading } from './components/Status';
import { About } from './pages/About';
import { Contact } from './pages/Contact';
import { Gallery } from './pages/Gallery';
import { Home } from './pages/Home';
import { MyBookings } from './pages/MyBookings';
import { NotFound } from './pages/NotFound';
import { Services } from './pages/Services';
import { Stylists } from './pages/Stylists';
import { useSite } from './site';
import type { Salon } from './types';

export default function App() {
  const { salon, services, cart, toggleCart, cartOpen, setCartOpen } = useSite();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setCartOpen(false);
  }, [pathname, setCartOpen]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-charcoal focus:p-3 focus:text-ivory">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1">
        {salon.error ? (
          <div className="shell py-16">
            <ErrorBox error={salon.error} onRetry={salon.retry} />
          </div>
        ) : !salon.data ? (
          <Loading />
        ) : (
          <motion.div key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.45 }}>
            <Routes>
              <Route path="/" element={<Home salon={salon.data} />} />
              <Route path="/services" element={<Services />} />
              <Route path="/stylists" element={<Stylists />} />
              <Route path="/gallery" element={<Gallery />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact salon={salon.data} />} />
              <Route path="/book" element={<div className="shell py-10 md:py-14"><BookingFlow salon={salon.data} /></div>} />
              <Route path="/my-bookings" element={<MyBookings salon={salon.data} />} />
              {/* The confirmation SMS/email links here */}
              <Route path="/booking/:token" element={<Manage salon={salon.data} />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </motion.div>
        )}
      </main>
      <Footer />

      {cartOpen && (
        <CartDrawer
          services={cart.flatMap((id) => services.find((s) => s.id === id) ?? [])}
          onRemove={toggleCart}
          onCheckout={() => {
            setCartOpen(false);
            navigate('/book', { state: { step: 'stylist' } });
          }}
          onAddMore={() => {
            setCartOpen(false);
            navigate('/book', { state: { step: 'services' } });
          }}
          onClose={() => setCartOpen(false)}
        />
      )}
    </div>
  );
}

function Manage({ salon }: { salon: Salon }) {
  const { token = '' } = useParams();
  return (
    <div className="shell py-10 md:py-14">
      <ManageBooking key={token} token={token} salon={salon} />
    </div>
  );
}
