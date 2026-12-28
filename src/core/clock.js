// Game calendar and speed control. Time advances in whole months; the normal
// pace is one month per three seconds, and 1× / 2× / 3× scale that cadence.
export const MONTH_MS = 3000;
export const SPEED_FACTORS = Object.freeze({ 0: 0, 1: 1, 2: 2, 3: 3 });
export const MONTH_NAMES = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
export const MONTH_LONG = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);

export function createClock(monthIndex = 0, speed = 1) {
  const validSpeed = Number.isInteger(speed) && speed >= 0 && speed <= 3 ? speed : 1;
  return { monthIndex, speed: validSpeed, lastSpeed: validSpeed || 1, accumulator: 0 };
}

export function setSpeed(clock, speed) {
  if (!Number.isInteger(speed) || speed < 0 || speed > 3) return clock.speed;
  if (speed > 0) clock.lastSpeed = speed;
  clock.speed = speed;
  return clock.speed;
}

export function togglePause(clock) {
  if (clock.speed === 0) setSpeed(clock, clock.lastSpeed || 1);
  else { clock.lastSpeed = clock.speed; clock.speed = 0; }
  return clock.speed;
}

// Advance the clock by real milliseconds. Returns how many whole months passed.
export function advanceClock(clock, deltaMs, baseMonthMs = MONTH_MS) {
  const factor = SPEED_FACTORS[clock.speed] ?? 0;
  if (factor <= 0 || !(deltaMs > 0)) return 0;
  clock.accumulator += Math.min(deltaMs, 5000) * factor; // clamp after tab switch
  let ticks = 0;
  while (clock.accumulator >= baseMonthMs) {
    clock.accumulator -= baseMonthMs;
    clock.monthIndex += 1;
    ticks += 1;
  }
  return ticks;
}

export function formatGameDate(startYear, monthIndex) {
  const total = Math.max(0, Math.floor(monthIndex));
  return {
    monthIndex: total % 12,
    year: startYear + Math.floor(total / 12),
    monthShort: MONTH_NAMES[total % 12],
    monthLong: MONTH_LONG[total % 12],
    label: `${MONTH_NAMES[total % 12]} ${startYear + Math.floor(total / 12)}`,
  };
}

export function speedLabel(speed) {
  return speed === 0 ? 'Paused' : speed === 1 ? 'Normal' : speed === 2 ? 'Fast' : 'Cheetah';
}
