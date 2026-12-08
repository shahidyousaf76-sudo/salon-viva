import { useId } from 'react';

interface Props {
  src?: string;
  alt: string;
  /** Makes each drawing different */
  seed: string;
  className?: string;
  eager?: boolean;
}

/** A photo, or a drawing of flowing strands of hair until there is one. */
export function Photo({ src, alt, seed, className = '', eager }: Props) {
  if (src) {
    return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`h-full w-full object-cover ${className}`} />;
  }
  return <Strands seed={seed} className={className} />;
}

const TONES = [
  ['#e6dacb', '#8b745f'],
  ['#ded2c4', '#5f5348'],
  ['#efe6da', '#a98f74'],
  ['#d8ccbd', '#463d35'],
  ['#e9e2d8', '#7c6f63'],
];

function random(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function Strands({ seed, className }: { seed: string; className: string }) {
  const id = useId();
  const rnd = random(seed);
  const [paper, ink] = TONES[Math.floor(rnd() * TONES.length)];
  const start = 60 + rnd() * 160;
  const sway = 90 + rnd() * 130;
  const flip = rnd() > 0.5 ? 1 : -1;
  const lift = rnd() * 120;

  return (
    <svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={`block h-full w-full ${className}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: `var(--strand-from, ${paper})` }} />
          <stop offset="1" style={{ stopColor: 'var(--strand-to, #f6f0e7)' }} />
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill={`url(#${id})`} />
      <g fill="none" style={{ stroke: `var(--strand-ink, ${ink})` }} strokeLinecap="round" transform={flip < 0 ? 'translate(400 0) scale(-1 1)' : undefined}>
        {Array.from({ length: 46 }, (_, i) => {
          const t = i / 45;
          const x = start + t * 130;
          return (
            <path
              key={i}
              d={`M${x - 40} -20 C${x + sway * (0.5 + t * 0.5)} ${120 + lift}, ${x - sway * (1 - t * 0.35)} ${250 + lift * 0.4}, ${x + sway * (0.35 + t * 0.7)} 520`}
              strokeWidth={0.6 + Math.abs(Math.sin(i * 1.7)) * 1.5}
              opacity={0.16 + Math.abs(Math.sin(i * 0.9)) * 0.42}
            />
          );
        })}
      </g>
    </svg>
  );
}
