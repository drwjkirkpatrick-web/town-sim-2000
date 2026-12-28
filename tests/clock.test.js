import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createClock, setSpeed, togglePause, advanceClock, formatGameDate, speedLabel,
  MONTH_MS, SPEED_FACTORS,
} from '../src/core/clock.js';

test('new clock starts paused or at normal speed with no accumulator', () => {
  const c = createClock(0, 1);
  assert.deepEqual({ ...c }, { monthIndex: 0, speed: 1, lastSpeed: 1, accumulator: 0 });
  assert.equal(createClock(5, 99).speed, 1);
  assert.equal(createClock(5, 0).speed, 0);
  assert.equal(createClock(5, 0).lastSpeed, 1);
});

test('paused clock never advances', () => {
  const c = createClock(0, 0);
  assert.equal(advanceClock(c, 100000), 0);
  assert.equal(c.monthIndex, 0);
  assert.equal(c.accumulator, 0);
});

test('speed multipliers change tick cadence exactly', () => {
  assert.deepEqual({ ...SPEED_FACTORS }, { 0: 0, 1: 1, 2: 2, 3: 3 });
  const c = createClock(0, 1);
  assert.equal(advanceClock(c, MONTH_MS - 1), 0);
  assert.equal(advanceClock(c, 1), 1);
  assert.equal(c.monthIndex, 1);
  c.accumulator = 0;
  setSpeed(c, 2);
  assert.equal(advanceClock(c, MONTH_MS / 2 - 1), 0);
  assert.equal(advanceClock(c, 1), 1);
  setSpeed(c, 3);
  c.accumulator = 0;
  assert.equal(advanceClock(c, MONTH_MS / 3), 1);
  assert.equal(c.monthIndex, 3);
  assert.equal(speedLabel(3), 'Cheetah');
});

test('large deltas are clamped and can never fast-forward more than a few months', () => {
  const c = createClock(0, 3);
  const ticks = advanceClock(c, 60_000);
  assert.equal(ticks, 5); // clamped to 5000ms * 3 / 3000 = five months
  const d = createClock(0, 3);
  assert.equal(advanceClock(d, 6000), 5);
});

test('setSpeed validates and togglePause remembers the last speed', () => {
  const c = createClock(0, 2);
  assert.equal(setSpeed(c, 7), 2);
  assert.equal(setSpeed(c, -1), 2);
  assert.equal(setSpeed(c, 3), 3);
  assert.equal(togglePause(c), 0);
  assert.equal(c.lastSpeed, 3);
  assert.equal(togglePause(c), 3);
});

test('calendar rolls over years and formats month labels', () => {
  assert.deepEqual(formatGameDate(2000, 0), { monthIndex: 0, year: 2000, monthShort: 'Jan', monthLong: 'January', label: 'Jan 2000' });
  assert.equal(formatGameDate(2000, 11).label, 'Dec 2000');
  assert.equal(formatGameDate(2000, 12).label, 'Jan 2001');
  assert.equal(formatGameDate(2000, 12).year, 2001);
  assert.equal(formatGameDate(2000, 25).label, 'Feb 2002');
  assert.equal(formatGameDate(2000, -5).label, 'Jan 2000');
});
