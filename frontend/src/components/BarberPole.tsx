import { useId } from 'react';

const PITCH = 120;
const BAND = PITCH / 4;
const COLOURS = ['#a6302b', '#fbf8f2', '#2b4568', '#fbf8f2'];
const FIRST = 60;

/** A stripe following the front of a cylinder, so it bends at the edges like a real pole */
const stripe = (y: number) =>
  `M40 ${y} C40 ${y - 22} 120 ${y - 38} 120 ${y - 60} V${y - 60 + BAND + 0.5} C120 ${y - 38 + BAND} 40 ${y - 22 + BAND} 40 ${y + BAND + 0.5} Z`;

/** A turning barber pole, leaning, with two labels. It stands still for people who ask their device for less motion. */
export function BarberPole({ labels }: { labels: [string, string] }) {
  const id = useId();
  const metal = `url(#${id}-metal)`;

  return (
    <svg viewBox="110 40 520 670" className="barber-pole" role="img" aria-label="A turning barber pole">
        <defs>
          {/* The golds are measured from the logo */}
          <clipPath id={`${id}-glass`}>
            <rect x="40" y="110" width="80" height="300" />
          </clipPath>
          <linearGradient id={`${id}-metal`}>
            <stop offset="0" stopColor="#955301" />
            <stop offset="0.12" stopColor="#c8851e" />
            <stop offset="0.26" stopColor="#fee17b" />
            <stop offset="0.33" stopColor="#fcf7ba" />
            <stop offset="0.42" stopColor="#fbcc60" />
            <stop offset="0.58" stopColor="#e3a031" />
            <stop offset="0.78" stopColor="#9a5803" />
            <stop offset="0.88" stopColor="#955301" />
            <stop offset="1" stopColor="#e59f2c" />
          </linearGradient>
          <linearGradient id={`${id}-shade`}>
            <stop offset="0" stopColor="#1f1d1b" stopOpacity="0.5" />
            <stop offset="0.22" stopColor="#1f1d1b" stopOpacity="0" />
            <stop offset="0.3" stopColor="#fff" stopOpacity="0.6" />
            <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.65" stopColor="#1f1d1b" stopOpacity="0" />
            <stop offset="1" stopColor="#1f1d1b" stopOpacity="0.55" />
          </linearGradient>
          <radialGradient id={`${id}-ball`} cx="0.36" cy="0.32" r="0.75">
            <stop offset="0" stopColor="#fcf7ba" />
            <stop offset="0.2" stopColor="#fee17b" />
            <stop offset="0.42" stopColor="#f5bd4b" />
            <stop offset="0.65" stopColor="#c8851e" />
            <stop offset="0.85" stopColor="#955301" />
            <stop offset="1" stopColor="#b56f0f" />
          </radialGradient>
          <radialGradient id={`${id}-floor`}>
            <stop offset="0" stopColor="#c8851e" stopOpacity="0.5" />
            <stop offset="1" stopColor="#c8851e" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="400" cy="690" rx="130" ry="16" fill={`url(#${id}-floor)`} />

        {/* Centred on the canvas, then leaned to the left */}
        <g transform="translate(270 350) rotate(-24) scale(1.28) translate(-80 -254)">
        <circle cx="80" cy="38" r="28" fill={`url(#${id}-ball)`} />
        <rect x="64" y="62" width="32" height="14" fill={metal} />
        <path d="M34 98 C34 82 54 74 64 74 H96 C106 74 126 82 126 98 Z" fill={metal} />
        <rect x="28" y="96" width="104" height="16" rx="3" fill={metal} />

        <g clipPath={`url(#${id}-glass)`}>
          <g className="barber-pole-stripes">
            {Array.from({ length: 20 }, (_, i) => (
              <path key={i} d={stripe(FIRST + i * BAND)} fill={COLOURS[i % 4]} />
            ))}
          </g>
          <rect x="40" y="110" width="80" height="300" fill={`url(#${id}-shade)`} />
        </g>

        <rect x="28" y="408" width="104" height="16" rx="3" fill={metal} />
        <path d="M34 422 C34 438 54 446 64 446 H96 C106 446 126 438 126 422 Z" fill={metal} />
        <rect x="64" y="444" width="32" height="14" fill={metal} />
        <circle cx="80" cy="476" r="22" fill={`url(#${id}-ball)`} />
        </g>

        <g className="barber-pole-label">
          <path d="M280 247 L330 197 H382" />
          <text x="394" y="205">{labels[0]}</text>
          <path d="M362 429 L412 379 H464" />
          <text x="476" y="387">{labels[1]}</text>
        </g>
    </svg>
  );
}
