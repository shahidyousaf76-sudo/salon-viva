import { Link } from 'react-router';
import { content } from '../content';
import { useSite } from '../site';
import { NAV } from './Header';
import { OpeningHours } from './OpeningHours';

export const socialLinks = Object.entries(content.social).filter(([, url]) => url);

export function Footer() {
  const { data: salon } = useSite().salon;
  if (!salon) return null;
  return (
    <footer className="bg-charcoal text-ivory">
      <div className="shell grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr]">
        <div>
          <p className="font-display text-4xl">{salon.name}</p>
          <p className="mt-3 text-sand">{content.tagline}</p>
          <Link to="/book" className="btn mt-7 bg-ivory text-charcoal hover:bg-sand">
            Book appointment
          </Link>
          {socialLinks.length > 0 && (
            <ul className="mt-8 flex gap-5 text-sm">
              {socialLinks.map(([name, url]) => (
                <li key={name}>
                  <a href={url} target="_blank" rel="noreferrer" className="border-b border-sand/50 pb-0.5 hover:border-ivory">
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <nav aria-label="Footer">
          <ul className="grid gap-2.5">
            {NAV.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="text-sand transition-colors hover:text-ivory">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/my-bookings" className="text-sand transition-colors hover:text-ivory">
                My bookings (change or cancel)
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <OpeningHours salon={salon} labelClass="text-sand" />
          <address className="mt-6 grid gap-1 text-sand not-italic">
            {salon.address && <span>{salon.address}</span>}
            {salon.phone && <a href={`tel:${salon.phone.replace(/\s/g, '')}`}>{salon.phone}</a>}
            {salon.email && <a href={`mailto:${salon.email}`}>{salon.email}</a>}
          </address>
        </div>
      </div>
      <div className="shell border-t border-white/15 py-6 text-sm text-sand">
        <p>Free cancellation up to {salon.freeCancelHours} hours before your appointment.</p>
      </div>
    </footer>
  );
}
