import { describe, expect, it } from "vitest";
import {
  describeEnvironment,
  periodOf,
  ticksUntilSunrise,
  ticksUntilSunset,
} from "@ai-civ/simulation";

describe("time periods", () => {
  it("classifies the four periods with default hours", () => {
    // tick = hour + 1 (day 1)
    expect(periodOf(1, 24)).toBe("night"); // 00:00
    expect(periodOf(5, 24)).toBe("night"); // 04:00
    expect(periodOf(7, 24)).toBe("morning"); // 06:00 dawn
    expect(periodOf(11, 24)).toBe("morning"); // 10:00
    expect(periodOf(13, 24)).toBe("day"); // 12:00 midday
    expect(periodOf(18, 24)).toBe("day"); // 17:00
    expect(periodOf(19, 24)).toBe("evening"); // 18:00
    expect(periodOf(22, 24)).toBe("evening"); // 21:00 dusk
    expect(periodOf(23, 24)).toBe("night"); // 22:00 nightfall
  });

  it("tick 0 is pre-dawn of day one", () => {
    expect(periodOf(0, 24)).toBe("night");
  });

  it("describes the full environmental state", () => {
    const env = describeEnvironment(25, 24); // day 2, hour 0
    expect(env.day).toBe(2);
    expect(env.hourOfDay).toBe(0);
    expect(env.isNight).toBe(true);
    expect(env.period).toBe("night");
  });

  it("counts down to sunrise and sunset", () => {
    // Tick 23 = hour 22, deep night; dawn at hour 6 next day => 8 ticks later.
    expect(ticksUntilSunrise(23, 24)).toBe(8);
    expect(ticksUntilSunrise(29, 24)).toBe(2); // hour 4 -> hour 6
    // Tick 13 = hour 12, mid-day; nightfall at hour 22 => 10 ticks later.
    expect(ticksUntilSunset(13, 24)).toBe(10);
    expect(ticksUntilSunset(22, 24)).toBe(1); // hour 21; the very next tick is night
  });
});
