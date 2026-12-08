import { useNavigate } from 'react-router';
import { content } from '../content';
import { photo, slug } from '../photos';
import { useSite } from '../site';
import type { Stylist } from '../types';

export function StylistCard({ stylist }: { stylist: Stylist }) {
  const { catalog } = useSite();
  const navigate = useNavigate();
  const extra = content.stylists[stylist.name.toLowerCase()];
  // Without written specialities, show the kinds of treatment they offer
  const offers = (catalog.data ?? []).filter((c) => c.services.some((s) => stylist.serviceIds.includes(s.id))).map((c) => c.name);
  const specialities = extra?.specialities ?? offers;
  const src = photo(`stylists/${slug(stylist.name)}`) ?? stylist.photoUrl ?? undefined;

  return (
    <article className="group flex h-full flex-col">
      <div className="aspect-[4/5] overflow-hidden bg-beige">
        {src ? (
          <img src={src} alt={stylist.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
        ) : (
          <div className="grid h-full place-items-center bg-gradient-to-br from-sand/60 to-beige">
            <span aria-hidden="true" className="font-display text-[8rem] leading-none font-light text-charcoal/70 uppercase transition-transform duration-700 group-hover:scale-105">
              {stylist.name.charAt(0)}
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col pt-5">
        <h3 className="text-[1.7rem] capitalize">{stylist.name}</h3>
        {stylist.title && <p className="mt-1 text-stone">{stylist.title}</p>}
        {extra?.experience && <p className="mt-1 text-sm text-stone">{extra.experience} of experience</p>}
        {stylist.bio && <p className="mt-3">{stylist.bio}</p>}
        {specialities.length > 0 && <p className="mt-3 text-sm text-stone">{specialities.join(' · ')}</p>}
        <div className="mt-auto pt-5">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/book', { state: { stylistId: stylist.id } })}>
            Book with <span className="capitalize">{stylist.name}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
