import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { addDays, formatDay, todayIn, weekdayOf } from '../format';
import type { Salon, Slot } from '../types';
import { useLoad } from '../useLoad';
import { ErrorBox, Loading } from './Status';

const WINDOW = 14;

interface Props {
  salon: Salon;
  serviceIds: string[];
  stylistId: string;
  selected?: { date: string; time: string } | null;
  onPick: (date: string, time: string) => void;
}

interface DayProps {
  salon: Salon;
  serviceIds: string[];
  stylistId: string;
  date: string | null;
  onDate: (date: string | null) => void;
  /** Chooses the first day with free times by itself */
  autoPick?: boolean;
}

/** A strip of days with free-time counts */
export function DayPicker({ salon, serviceIds, stylistId, date, onDate, autoPick }: DayProps) {
  const today = todayIn(salon.timezone);
  const lastDay = addDays(today, salon.maxDaysAhead);
  // Opens on the two weeks that hold the chosen day
  const [from, setFrom] = useState(() => (date && date > today ? addDays(today, Math.floor(daysBetween(today, date) / WINDOW) * WINDOW) : today));
  const what = `${serviceIds.join(',')}|${stylistId}`;

  const windowDays = Math.min(WINDOW, daysBetween(from, lastDay) + 1);
  const days = useLoad(() => api.days(serviceIds, stylistId, from, windowDays), `${what}|${from}`);

  // Open the first day that has free times, unless the chosen day is already in view
  useEffect(() => {
    if (!autoPick || !days.data || days.loading) return;
    if (date && days.data.some((d) => d.date === date && d.freeSlots > 0)) return;
    onDate(days.data.find((d) => d.freeSlots > 0)?.date ?? null);
  }, [days.data, days.loading]);

  const closed = useMemo(
    () => new Set(salon.openingHours.filter((h) => !h.open).map((h) => h.weekday)),
    [salon.openingHours],
  );

  return (
    <div className="picker">
      <div className="picker-nav">
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Earlier dates"
          disabled={from <= today}
          onClick={() => setFrom(maxDay(today, addDays(from, -WINDOW)))}
        >
          ‹
        </button>
        <span className="picker-range">
          {formatDay(from, { day: 'numeric', month: 'short' })} – {formatDay(addDays(from, windowDays - 1), { day: 'numeric', month: 'short' })}
        </span>
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Later dates"
          disabled={addDays(from, WINDOW) > lastDay}
          onClick={() => setFrom(addDays(from, WINDOW))}
        >
          ›
        </button>
      </div>

      {days.error ? (
        <ErrorBox error={days.error} onRetry={days.retry} />
      ) : (
        <div className={`day-strip ${days.loading ? 'is-loading' : ''}`} role="listbox" aria-label="Choose a day">
          {(days.data ?? []).map((d) => {
            const full = d.freeSlots === 0;
            return (
              <button
                key={d.date}
                type="button"
                role="option"
                aria-selected={d.date === date}
                className={`day ${d.date === date ? 'is-selected' : ''}`}
                disabled={full}
                onClick={() => onDate(d.date)}
              >
                <span className="day-name">{formatDay(d.date, { weekday: 'short' })}</span>
                <span className="day-num">{formatDay(d.date, { day: 'numeric' })}</span>
                <span className="day-note">{full ? (closed.has(weekdayOf(d.date)) ? 'Closed' : 'Full') : `${d.freeSlots} free`}</span>
              </button>
            );
          })}
        </div>
      )}

      {days.data && !days.loading && days.data.every((d) => d.freeSlots === 0) && (
        <p className="muted mt-4">No free times in these two weeks. Try later dates.</p>
      )}
    </div>
  );
}

interface SlotProps {
  serviceIds: string[];
  stylistId: string;
  date: string;
  selected?: { date: string; time: string } | null;
  onPick: (date: string, time: string) => void;
}

/** The free times on one day */
export function SlotPicker({ serviceIds, stylistId, date, selected, onPick }: SlotProps) {
  const slots = useLoad(() => api.slots(serviceIds, stylistId, date), `${serviceIds.join(',')}|${stylistId}|${date}`);
  if (slots.error) return <ErrorBox error={slots.error} onRetry={slots.retry} />;
  if (slots.loading) return <Loading label="Finding free times…" />;
  return <SlotGroups slots={slots.data ?? []} date={date} selected={selected} onPick={onPick} />;
}

/** Day and time together, for moving a booking */
export function DateTimePicker({ salon, serviceIds, stylistId, selected, onPick }: Props) {
  const [date, setDate] = useState<string | null>(selected?.date ?? null);
  return (
    <>
      <DayPicker salon={salon} serviceIds={serviceIds} stylistId={stylistId} date={date} onDate={setDate} autoPick />
      {date && (
        <div className="slots">
          <h3 className="slots-title">{formatDay(date)}</h3>
          <SlotPicker serviceIds={serviceIds} stylistId={stylistId} date={date} selected={selected} onPick={onPick} />
        </div>
      )}
    </>
  );
}

function SlotGroups({ slots, date, selected, onPick }: { slots: Slot[]; date: string } & Pick<Props, 'selected' | 'onPick'>) {
  if (!slots.length) return <p className="muted">That day just filled up. Please choose another day.</p>;
  const groups = [
    { label: 'Morning', items: slots.filter((s) => s.time < '12:00') },
    { label: 'Afternoon', items: slots.filter((s) => s.time >= '12:00' && s.time < '17:00') },
    { label: 'Evening', items: slots.filter((s) => s.time >= '17:00') },
  ].filter((g) => g.items.length);

  return (
    <>
      {groups.map((g) => (
        <div key={g.label} className="slot-group">
          <h4>{g.label}</h4>
          <div className="slot-grid">
            {g.items.map((s) => {
              const isSelected = selected?.date === date && selected.time === s.time;
              return (
                <button
                  key={s.time}
                  type="button"
                  className={`slot ${isSelected ? 'is-selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onPick(date, s.time)}
                >
                  {s.time}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

const maxDay = (a: string, b: string) => (a > b ? a : b);
