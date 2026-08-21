import { hourOfDay } from "@ai-civ/shared";
import { SIM_CONFIG } from "./config.js";

/**
 * Environmental time (P003). A deterministic, serializable-by-derivation
 * view of simulation time: everything below is computed from the tick —
 * no wall clocks, no stored state, no drift.
 */

export type TimePeriod = "night" | "morning" | "day" | "evening";

/**
 * The current time period. Boundaries come from config so they are tunable:
 * night [nightStart..dayStart), morning [dayStart..morningEnd),
 * day [morningEnd..eveningStart), evening [eveningStart..nightStart).
 */
export function periodOf(tick: number, ticksPerDay: number): TimePeriod {
  const fraction = tick >= 1 ? ((tick - 1) % ticksPerDay) / ticksPerDay : 0;
  const hours = fraction * 24;
  const { dayStartHour, morningEndHour, eveningStartHour, nightStartHour } = SIM_CONFIG.dayCycle;
  if (hours < dayStartHour || hours >= nightStartHour) return "night";
  if (hours < morningEndHour) return "morning";
  if (hours < eveningStartHour) return "day";
  return "evening";
}

/** True when the tick falls in the night window (single source of truth). */
export function isNightTick(tick: number, ticksPerDay: number): boolean {
  return periodOf(tick, ticksPerDay) === "night";
}

/** Ticks until the next dawn (sunrise). Always >= 1 for any in-night tick. */
export function ticksUntilSunrise(tick: number, ticksPerDay: number): number {
  for (let i = 1; i <= ticksPerDay; i++) {
    if (!isNightTick(tick + i, ticksPerDay)) return i;
  }
  return ticksPerDay;
}

/** Ticks until the next nightfall (sunset). Always >= 1 for any in-day tick. */
export function ticksUntilSunset(tick: number, ticksPerDay: number): number {
  for (let i = 1; i <= ticksPerDay; i++) {
    if (isNightTick(tick + i, ticksPerDay)) return i;
  }
  return ticksPerDay;
}

/** The full environmental snapshot derivable from time alone. */
export interface EnvironmentalState {
  period: TimePeriod;
  isNight: boolean;
  /** Hour within the day, in [0, ticksPerDay). */
  hourOfDay: number;
  day: number;
}

export function describeEnvironment(tick: number, ticksPerDay: number): EnvironmentalState {
  return {
    period: periodOf(tick, ticksPerDay),
    isNight: isNightTick(tick, ticksPerDay),
    hourOfDay: hourOfDay(Math.max(tick, 1), ticksPerDay),
    day: Math.floor((Math.max(tick, 1) - 1) / ticksPerDay) + 1,
  };
}
