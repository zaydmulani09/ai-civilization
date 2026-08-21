/**
 * Simulated time. The world advances in discrete ticks.
 *
 * One tick represents one simulated hour by default (`ticksPerDay: 24`),
 * but the mapping is a world-level setting, never hardcoded logic.
 */
export interface SimulationTime {
  /** Number of ticks elapsed since the world was created. The first tick is tick 1. */
  tick: number;
  /** How many ticks make up one in-world day. */
  ticksPerDay: number;
}

/** The 1-based day the given tick falls in. */
export function dayOf(tick: number, ticksPerDay: number): number {
  return Math.floor((Math.max(tick, 1) - 1) / ticksPerDay) + 1;
}

/** True when `tick` is the first tick of a new day (including tick 1, "Day 1 begins"). */
export function isDayStart(tick: number, ticksPerDay: number): boolean {
  return tick >= 1 && (tick - 1) % ticksPerDay === 0;
}

/**
 * The hour of day (0..ticksPerDay) a tick falls in. Tick 1 begins at hour 0.
 * With the default 24 ticks/day, one tick equals one hour.
 */
export function hourOfDay(tick: number, ticksPerDay: number): number {
  if (tick < 1) return 0;
  return (tick - 1) % ticksPerDay;
}

export function createTime(ticksPerDay = 24): SimulationTime {
  return { tick: 0, ticksPerDay };
}

export function advanceOneTick(time: SimulationTime): SimulationTime {
  return { ...time, tick: time.tick + 1 };
}
