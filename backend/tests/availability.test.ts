import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freeSlots, orderByLoad, overlaps } from '../src/lib/availability';
import { normalizePhone } from '../src/lib/phone';
import { addDays, fromHm, localToUtc, toHm, utcToLocal, weekdayOf } from '../src/lib/time';

const base = {
  opening: [fromHm('09:00'), fromHm('18:00')] as [number, number],
  working: [fromHm('09:00'), fromHm('18:00')] as [number, number],
  bookings: [] as [number, number][],
  blocks: [] as [number, number][],
  durationMin: 60,
  intervalMin: 15,
  bufferMin: 10,
};

test('an empty day offers every 15 minutes until the service no longer fits', () => {
  const slots = freeSlots(base);
  assert.equal(toHm(slots[0]), '09:00');
  assert.equal(toHm(slots.at(-1)!), '17:00');
  assert.equal(slots.length, 33);
});

test('closed salon or day off gives no slots', () => {
  assert.deepEqual(freeSlots({ ...base, opening: null }), []);
  assert.deepEqual(freeSlots({ ...base, working: null }), []);
});

test('keeps the buffer free around existing bookings', () => {
  const slots = freeSlots({ ...base, bookings: [[fromHm('11:00'), fromHm('12:00')]] }).map(toHm);
  assert.ok(slots.includes('09:45'), '09:45–10:45 leaves 15 min before 11:00');
  assert.ok(!slots.includes('10:00'), '10:00–11:00 leaves no buffer');
  assert.ok(!slots.includes('12:00'), '12:00 starts inside the buffer after 12:00');
  assert.ok(slots.includes('12:15'));
});

test('time off blocks without buffer', () => {
  const slots = freeSlots({ ...base, blocks: [[fromHm('12:00'), fromHm('12:30')]] }).map(toHm);
  assert.ok(slots.includes('11:00'), 'ends exactly when lunch starts');
  assert.ok(!slots.includes('11:15'));
  assert.ok(slots.includes('12:30'));
});

test('respects the earliest start (minimum notice)', () => {
  const slots = freeSlots({ ...base, earliestStartMin: fromHm('14:05') }).map(toHm);
  assert.equal(slots[0], '14:15');
});

test('a 3-hour balayage only fits where there is room', () => {
  const slots = freeSlots({ ...base, durationMin: 180, bookings: [[fromHm('13:00'), fromHm('14:00')]] }).map(toHm);
  // Must finish by 12:50 to keep the 10-minute buffer before 13:00
  assert.deepEqual(slots.slice(0, 4), ['09:00', '09:15', '09:30', '09:45']);
  assert.ok(!slots.includes('10:00'));
  assert.ok(slots.includes('14:15'));
  assert.equal(slots.at(-1), '15:00');
});

test('overlaps treats touching ranges as free', () => {
  assert.equal(overlaps(540, 600, 600, 660), false);
  assert.equal(overlaps(540, 601, 600, 660), true);
  assert.equal(overlaps(540, 600, 605, 660, 10), true);
});

test('no preference picks the least busy stylist first', () => {
  assert.deepEqual(orderByLoad([{ id: 'maja', load: 4 }, { id: 'jonas', load: 2 }, { id: 'sofie', load: 2 }]), [
    'jonas',
    'sofie',
    'maja',
  ]);
});

test('Copenhagen time converts correctly in winter and summer', () => {
  assert.equal(localToUtc('2026-11-10', fromHm('09:00'), 'Europe/Copenhagen').toISOString(), '2026-11-10T08:00:00.000Z');
  assert.equal(localToUtc('2026-07-14', fromHm('09:00'), 'Europe/Copenhagen').toISOString(), '2026-07-14T07:00:00.000Z');
  const back = utcToLocal(new Date('2026-07-14T07:00:00Z'), 'Europe/Copenhagen');
  assert.deepEqual(back, { day: '2026-07-14', minutes: 540, weekday: 2 });
});

test('day helpers', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(weekdayOf('2026-11-10'), 2); // Tuesday
});

test('phone numbers are normalised', () => {
  assert.equal(normalizePhone('20 12 34 56'), '+4520123456');
  assert.equal(normalizePhone('+45 20123456'), '+4520123456');
  assert.equal(normalizePhone('0046701234567'), '+46701234567');
  assert.equal(normalizePhone('123'), null);
});
