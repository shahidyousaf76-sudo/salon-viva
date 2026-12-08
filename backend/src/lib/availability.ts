/**
 * Pure slot-finding logic (no database), so it is easy to test.
 * All values are minutes after local midnight.
 */

export type Range = [start: number, end: number];

export interface DayInput {
  /** Salon opening hours that day, or null when closed */
  opening: Range | null;
  /** The stylist's working hours that day, or null on a day off */
  working: Range | null;
  /** Existing appointments. The buffer is kept free before and after these. */
  bookings: Range[];
  /** Time off, lunch, training. No buffer around these. */
  blocks: Range[];
  durationMin: number;
  intervalMin: number;
  bufferMin: number;
  /** Earliest allowed start (used for "book at least 2 hours ahead" on today) */
  earliestStartMin?: number;
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number, gap = 0): boolean {
  return aStart < bEnd + gap && bStart < aEnd + gap;
}

export function freeSlots(input: DayInput): number[] {
  const { opening, working, durationMin, intervalMin, bufferMin } = input;
  if (!opening || !working || durationMin <= 0 || intervalMin <= 0) return [];

  const dayStart = Math.max(opening[0], working[0]);
  const dayEnd = Math.min(opening[1], working[1]);
  const out: number[] = [];

  let t = dayStart;
  if (t % intervalMin !== 0) t += intervalMin - (t % intervalMin);

  for (; t + durationMin <= dayEnd; t += intervalMin) {
    if (input.earliestStartMin !== undefined && t < input.earliestStartMin) continue;
    const end = t + durationMin;
    const clashesBooking = input.bookings.some(([a, b]) => overlaps(t, end, a, b, bufferMin));
    if (clashesBooking) continue;
    const clashesBlock = input.blocks.some(([a, b]) => overlaps(t, end, a, b));
    if (clashesBlock) continue;
    out.push(t);
  }
  return out;
}

/** For "No preference": the least busy stylist first, keeping the given order on ties */
export function orderByLoad<T extends { id: string; load: number }>(candidates: T[]): string[] {
  return candidates
    .map((c, i) => ({ ...c, i }))
    .sort((a, b) => a.load - b.load || a.i - b.i)
    .map((c) => c.id);
}
