import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import { readCart, saveCart } from './components/Cart';
import type { Category, Salon, Service, Stylist } from './types';
import { useLoad } from './useLoad';

export const MAX_SERVICES = 5;

interface Loaded<T> {
  data?: T;
  error?: Error;
  retry: () => void;
}

interface Site {
  salon: Loaded<Salon>;
  catalog: Loaded<Category[]>;
  team: Loaded<Stylist[]>;
  services: Service[];
  /** Ids of the chosen services */
  cart: string[];
  setCart: (ids: string[]) => void;
  toggleCart: (id: string) => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
}

const SiteContext = createContext<Site | null>(null);

export function useSite(): Site {
  const site = useContext(SiteContext);
  if (!site) throw new Error('useSite needs SiteProvider');
  return site;
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const salon = useLoad(api.salon, 'salon');
  const catalog = useLoad(api.services, 'services');
  const team = useLoad(api.stylists, 'stylists');
  const [cart, setCart] = useState(readCart);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => saveCart(cart), [cart]);

  const services = useMemo(() => (catalog.data ?? []).flatMap((c) => c.services), [catalog.data]);

  // A saved cart can hold services the salon has since removed
  useEffect(() => {
    if (!catalog.data) return;
    const known = new Set(services.map((s) => s.id));
    const valid = [...new Set(cart)].filter((id) => known.has(id)).slice(0, MAX_SERVICES);
    if (valid.length !== cart.length) setCart(valid);
  }, [catalog.data, services, cart]);

  const toggleCart = useCallback(
    (id: string) =>
      setCart((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length < MAX_SERVICES ? [...now, id] : now)),
    [],
  );

  return (
    <SiteContext.Provider value={{ salon, catalog, team, services, cart, setCart, toggleCart, cartOpen, setCartOpen }}>
      {children}
    </SiteContext.Provider>
  );
}
