import { Clock } from 'lucide-react';
import { useNavigate } from 'react-router';
import { duration, kr } from '../format';
import { photo, slug } from '../photos';
import { MAX_SERVICES, useSite } from '../site';
import type { Service } from '../types';
import { Photo } from './Photo';

export function ServiceCard({ service }: { service: Service }) {
  const { cart, toggleCart } = useSite();
  const navigate = useNavigate();

  function book() {
    const inCart = cart.includes(service.id);
    const full = !inCart && cart.length >= MAX_SERVICES;
    if (!inCart && !full) toggleCart(service.id);
    navigate('/book', { state: full ? { notice: `Your cart is full. You can book up to ${MAX_SERVICES} treatments in one visit.` } : { step: 'stylist' } });
  }

  return (
    <article className="group flex h-full flex-col">
      <div className="aspect-[4/5] overflow-hidden bg-beige">
        <div className="h-full transition-transform duration-700 ease-out group-hover:scale-[1.04]">
          <Photo src={photo(`services/${slug(service.name)}`)} alt={service.name} seed={service.name} />
        </div>
      </div>
      <div className="flex flex-1 flex-col pt-5">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-[1.45rem]">{service.name}</h3>
          <span className="shrink-0 font-medium tabular-nums">{kr(service.price)}</span>
        </div>
        {service.description && <p className="mt-1.5 text-stone">{service.description}</p>}
        <div className="mt-auto flex items-center justify-between gap-4 pt-5">
          <span className="inline-flex items-center gap-1.5 text-sm text-stone">
            <Clock size={15} strokeWidth={1.6} aria-hidden="true" /> {duration(service.durationMin)}
          </span>
          <button type="button" className="btn btn-ghost" aria-label={`Book ${service.name} now`} onClick={book}>
            Book now
          </button>
        </div>
      </div>
    </article>
  );
}
