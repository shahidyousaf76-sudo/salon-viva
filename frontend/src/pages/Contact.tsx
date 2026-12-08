import { ArrowRight, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router';
import { OpeningHours } from '../components/OpeningHours';
import { PageIntro } from '../components/PageIntro';
import { socialLinks } from '../components/Footer';
import type { Salon } from '../types';
import { useTitle } from '../useTitle';

export function Contact({ salon }: { salon: Salon }) {
  useTitle('Contact');
  const icon = { size: 20, strokeWidth: 1.5, 'aria-hidden': true, className: 'mt-1 shrink-0' } as const;
  return (
    <>
      <PageIntro title="Contact">The quickest way to find a time is to book online. You can change or cancel until {salon.freeCancelHours} hours before.</PageIntro>
      <div className="shell grid gap-14 border-t border-line py-14 pb-24 md:grid-cols-2">
        <div>
          <h2 className="mb-6 text-3xl font-light">Find us</h2>
          <ul className="grid gap-5 text-lg">
            {salon.address && (
              <li className="flex gap-3">
                <MapPin {...icon} />
                <span>
                  {salon.address}
                  <a
                    className="arrow-link mt-2 flex w-fit text-base"
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${salon.name}, ${salon.address}`)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in maps <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                  </a>
                </span>
              </li>
            )}
            {salon.phone && (
              <li className="flex gap-3">
                <Phone {...icon} />
                <a href={`tel:${salon.phone.replace(/\s/g, '')}`}>{salon.phone}</a>
              </li>
            )}
            {salon.email && (
              <li className="flex gap-3">
                <Mail {...icon} />
                <a href={`mailto:${salon.email}`}>{salon.email}</a>
              </li>
            )}
            {socialLinks.map(([name, url]) => (
              <li key={name}>
                <a href={url} target="_blank" rel="noreferrer" className="arrow-link">
                  {name}
                </a>
              </li>
            ))}
          </ul>
          <Link to="/book" className="btn btn-primary mt-8 px-8 py-4">
            Book appointment
          </Link>
        </div>
        <div>
          <h2 className="mb-6 text-3xl font-light">Opening hours</h2>
          <OpeningHours salon={salon} />
        </div>
      </div>
    </>
  );
}
