import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import logo from '../assets/viva-salon-logo.png';
import { BarberPole } from '../components/BarberPole';
import { OpeningHours } from '../components/OpeningHours';
import { Photo } from '../components/Photo';
import { Reveal } from '../components/Reveal';
import { ServiceCard } from '../components/ServiceCard';
import { StylistCard } from '../components/StylistCard';
import { content, GALLERY } from '../content';
import { galleryPhotos, photo } from '../photos';
import { useSite } from '../site';
import type { Salon } from '../types';
import { useTitle } from '../useTitle';

export function Home({ salon }: { salon: Salon }) {
  useTitle();
  const { services, team } = useSite();
  const named = content.signatureServices.flatMap((n) => services.find((s) => s.name === n) ?? []);
  const featured = named.length ? named : services.slice(0, 4);
  const looks = GALLERY.filter((g) => g.id !== 'salon').slice(0, 4);
  const feed = GALLERY.flatMap((g) => galleryPhotos(g.id)).slice(0, 8);

  return (
    <>
      <section className="hero">
        <svg className="hero-texture" aria-hidden="true">
          <filter id="hero-scuffs">
            <feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="5" seed="8" />
            <feColorMatrix values="0 0 0 0 0.75  0 0 0 0 0.68  0 0 0 0 0.56  0 0 0 7 -4.1" />
          </filter>
          <rect width="100%" height="100%" filter="url(#hero-scuffs)" />
        </svg>
        <div className="shell hero-inner">
          <Reveal className="relative">
            <img src={logo} alt="Viva Salon" width={480} height={480} className="hero-logo" />
            <h1 className="text-[min(12vw,4.5rem)] leading-[1.06] font-light lg:text-[clamp(3rem,5vw,4.9rem)]">
              {content.heroTitle.split(/(?<=,) /).map((line) => (
                <span key={line} className="block">
                  {line}{' '}
                </span>
              ))}
            </h1>
            <p className="mt-6 max-w-[46ch] text-lg text-stone">{content.intro}</p>
            <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-5">
              <Link to="/book" className="btn btn-primary px-8 py-4">
                Book appointment
              </Link>
              <Link to="/services" className="arrow-link">
                See treatments <ArrowRight size={17} strokeWidth={1.6} aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
          <div className="hero-visual">
            {photo('hero') ? <Photo src={photo('hero')} alt={`Inside ${salon.name}`} seed="hero strands" eager /> : <BarberPole labels={content.heroLabels} />}
          </div>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="shell py-20 md:py-28">
          <Reveal className="mb-12 flex flex-wrap items-end justify-between gap-6">
            <h2 className="text-[clamp(2.2rem,5vw,3.8rem)] font-light">Signature treatments</h2>
            <Link to="/services" className="arrow-link">
              Full price list <ArrowRight size={17} strokeWidth={1.6} aria-hidden="true" />
            </Link>
          </Reveal>
          <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((s, i) => (
              <Reveal key={s.id} delay={i * 0.08}>
                <ServiceCard service={s} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      <section className="bg-beige py-20 md:py-28">
        <div className="shell">
          <Reveal>
            <h2 className="mb-12 text-[clamp(2.2rem,5vw,3.8rem)] font-light">Find your look</h2>
          </Reveal>
          <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">
            {looks.map((g, i) => (
              <Reveal key={g.id} delay={i * 0.08}>
                <Link to={`/gallery?category=${g.id}`} className="group block">
                  <div className="aspect-[3/4] overflow-hidden">
                    <div className="h-full transition-transform duration-700 ease-out group-hover:scale-[1.05]">
                      <Photo src={galleryPhotos(g.id)[0]} alt="" seed={`look ${g.id}`} />
                    </div>
                  </div>
                  <span className="mt-3 block font-display text-xl md:text-2xl">{g.label}</span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {team.data && team.data.length > 0 && (
        <section className="shell py-20 md:py-28">
          <Reveal className="mb-12 flex flex-wrap items-end justify-between gap-6">
            <h2 className="text-[clamp(2.2rem,5vw,3.8rem)] font-light">Meet our stylists</h2>
            <Link to="/stylists" className="arrow-link">
              The team <ArrowRight size={17} strokeWidth={1.6} aria-hidden="true" />
            </Link>
          </Reveal>
          <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {team.data.slice(0, 3).map((s, i) => (
              <Reveal key={s.id} delay={i * 0.08}>
                <StylistCard stylist={s} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {content.testimonials.length > 0 && (
        <section className="border-y border-line py-20 md:py-28">
          <div className="shell">
            <h2 className="mb-12 text-[clamp(2.2rem,5vw,3.8rem)] font-light">What clients say</h2>
            <div className="grid gap-10 md:grid-cols-3">
              {content.testimonials.map((t) => (
                <figure key={t.name + t.quote}>
                  <blockquote className="font-display text-2xl leading-snug">“{t.quote}”</blockquote>
                  <figcaption className="mt-4 text-stone">{t.name}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {feed.length >= 4 && (
        <section aria-label="From the salon" className="grid grid-cols-2 gap-1 md:grid-cols-4">
          {feed.map((src) => (
            <Link key={src} to="/gallery" className="group block aspect-square overflow-hidden" aria-label="Open the gallery">
              <img src={src} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
            </Link>
          ))}
        </section>
      )}

      <section className="border-t border-line">
        <div className="shell grid gap-12 py-20 md:grid-cols-2 md:py-28">
          <Reveal>
            <h2 className="text-[clamp(2.2rem,5vw,3.8rem)] font-light">Visit us</h2>
            <div className="mt-6 grid gap-1 text-lg text-stone">
              {salon.address && <p>{salon.address}</p>}
              {salon.phone && <a href={`tel:${salon.phone.replace(/\s/g, '')}`}>{salon.phone}</a>}
              {salon.email && <a href={`mailto:${salon.email}`}>{salon.email}</a>}
            </div>
            <Link to="/contact" className="arrow-link mt-8">
              Contact and directions <ArrowRight size={17} strokeWidth={1.6} aria-hidden="true" />
            </Link>
          </Reveal>
          <Reveal delay={0.1}>
            <h3 className="mb-5 text-2xl">Opening hours</h3>
            <OpeningHours salon={salon} />
          </Reveal>
        </div>
      </section>
    </>
  );
}
