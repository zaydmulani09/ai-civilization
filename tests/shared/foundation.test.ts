import { describe, expect, it } from "vitest";
import {
  createRng,
  createRngState,
  createTime,
  dayOf,
  deriveWorldId,
  fnv1a,
  isDayStart,
} from "@ai-civ/shared";

describe("SimulationTime", () => {
  it("starts at tick zero", () => {
    expect(createTime().tick).toBe(0);
    expect(createTime().ticksPerDay).toBe(24);
  });

  it("computes the day of a tick", () => {
    // Day boundaries: day 1 covers ticks 1..ticksPerDay, day 2 the next block.
    expect(dayOf(0, 24)).toBe(1);
    expect(dayOf(1, 24)).toBe(1);
    expect(dayOf(24, 24)).toBe(1);
    expect(dayOf(25, 24)).toBe(2);
    expect(dayOf(73, 24)).toBe(4);
  });

  it("marks day starts including the first tick", () => {
    expect(isDayStart(1, 24)).toBe(true);
    expect(isDayStart(2, 24)).toBe(false);
    expect(isDayStart(25, 24)).toBe(true);
    expect(isDayStart(48, 24)).toBe(false);
  });
});

describe("deterministic RNG (mulberry32)", () => {
  it("produces identical sequences for identical seeds", () => {
    const a = createRng(createRngState(1234));
    const b = createRng(createRngState(1234));
    const seqA = [a.next(), a.next(), a.next()];
    const seqB = [b.next(), b.next(), b.next()];
    expect(seqA).toEqual(seqB);
  });

  it("produces different sequences for different seeds", () => {
    const a = createRng(createRngState(1));
    const b = createRng(createRngState(2));
    expect(a.next()).not.toBe(b.next());
  });

  it("int() stays within bounds", () => {
    const rng = createRng(createRngState(7));
    for (let i = 0; i < 500; i++) {
      const value = rng.int(3, 9);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(9);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it("pick() rejects empty lists and returns members otherwise", () => {
    const rng = createRng(createRngState(7));
    expect(() => rng.pick([])).toThrow();
    const pool = ["a", "b", "c"] as const;
    for (let i = 0; i < 50; i++) expect(pool).toContain(rng.pick(pool));
  });
});

describe("deriveWorldId", () => {
  it("is stable for identical inputs", () => {
    expect(deriveWorldId("Aurelia", 42)).toBe(deriveWorldId("Aurelia", 42));
  });

  it("differs across names and seeds", () => {
    expect(deriveWorldId("Aurelia", 42)).not.toBe(deriveWorldId("Borealis", 42));
    expect(deriveWorldId("Aurelia", 42)).not.toBe(deriveWorldId("Aurelia", 43));
  });

  it("fnv1a is deterministic", () => {
    expect(fnv1a("test")).toBe(fnv1a("test"));
  });
});
