import { WEEKDAYS } from '../format';
import type { Salon } from '../types';

export function OpeningHours({ salon, labelClass = 'text-stone' }: { salon: Salon; labelClass?: string }) {
  // Monday first, Sunday last
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => salon.openingHours.find((h) => h.weekday === d) ?? { weekday: d, open: null, close: null });
  return (
    <dl className="grid max-w-xs gap-1.5">
      {week.map((h) => (
        <div key={h.weekday} className="flex justify-between gap-6">
          <dt className={labelClass}>{WEEKDAYS[h.weekday]}</dt>
          <dd className="tabular-nums">{h.open ? `${h.open}–${h.close}` : 'Closed'}</dd>
        </div>
      ))}
    </dl>
  );
}
