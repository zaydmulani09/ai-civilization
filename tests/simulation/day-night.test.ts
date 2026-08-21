import { describe, expect, it } from "vitest";
import { hourOfDay } from "@ai-civ/shared";
import type { NpcEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import {
  SIM_CONFIG,
  SimulationEngine,
  buildDecisionContext,
  decayNeeds,
  isNightTick,
} from "@ai-civ/simulation";

describe("day/night cycle boundaries", () => {
  it("computes the hour of a tick", () => {
    expect(hourOfDay(0, 24)).toBe(0); // pre-first-tick
    expect(hourOfDay(1, 24)).toBe(0); // midnight begins day 1
    expect(hourOfDay(7, 24)).toBe(6); // dawn
    expect(hourOfDay(13, 24)).toBe(12); // noon
    expect(hourOfDay(23, 24)).toBe(22); // nightfall
  });

  it("marks night between 22:00 and 06:00", () => {
    expect(isNightTick(1, 24)).toBe(true); // hour 0 < 6
    expect(isNightTick(6, 24)).toBe(true); // hour 5 < 6
    expect(isNightTick(7, 24)).toBe(false); // hour 6 == dawn
    expect(isNightTick(22, 24)).toBe(false); // hour 21
    expect(isNightTick(23, 24)).toBe(true); // hour 22 == nightfall
    expect(isNightTick(24, 24)).toBe(true); // hour 23
  });

  it("scales to non-default ticksPerDay", () => {
    // Night begins at fraction 22/24 (~0.9167).
    expect(isNightTick(46, 48)).toBe(true); // 45/48 = 0.9375
    expect(isNightTick(44, 48)).toBe(false); // 43/48 ~ 0.896 < nightfall
    expect(isNightTick(13, 48)).toBe(false); // dawn edge: 12/48 == 6/24
    expect(isNightTick(12, 48)).toBe(true); // 11/48 < dawn
  });
});

describe("night multiplies need decay (unit)", () => {
  const npcWith = (energy: number, safety: number): NpcEntity => {
    const engine = SimulationEngine.createWorld({ name: "U", seed: 1 });
    engine.spawnNpc({ name: "Unit" });
    const npc = engine.getEntity("npc-1");
    if (!npc || npc.kind !== "npc") throw new Error("missing npc");
    npc.traits = { socialDrive: 1, appetite: 1 };
    npc.needs.energy = energy;
    npc.needs.safety = safety;
    return structuredClone(npc);
  };

  it("energy urgency grows at the base rate by day and the multiplied rate at night", () => {
    const dayNpc = npcWith(10, 10);
    const nightNpc = structuredClone(dayNpc);

    decayNeeds(dayNpc, SIM_CONFIG, false);
    decayNeeds(nightNpc, SIM_CONFIG, true);

    const base = SIM_CONFIG.needRates.energy;
    expect(dayNpc.needs.energy - 10).toBeCloseTo(base, 5);
    expect(nightNpc.needs.energy - 10).toBeCloseTo(
      base * (SIM_CONFIG.dayCycle.nightRateMultipliers.energy ?? 1),
      5,
    );
  });

  it("safety urgency rises faster in darkness", () => {
    const dayNpc = npcWith(0, 40);
    const nightNpc = structuredClone(dayNpc);
    decayNeeds(dayNpc, SIM_CONFIG, false);
    decayNeeds(nightNpc, SIM_CONFIG, true);
    const dayDelta = dayNpc.needs.safety - 40;
    const nightDelta = nightNpc.needs.safety - 40;
    expect(nightDelta).toBeCloseTo(
      dayDelta * (SIM_CONFIG.dayCycle.nightRateMultipliers.safety ?? 1),
      5,
    );
    expect(nightDelta).toBeGreaterThan(dayDelta);
  });

  it("hunger is untouched by the night multiplier (traits scale it instead)", () => {
    const a = npcWith(0, 0);
    const b = structuredClone(a);
    decayNeeds(a, SIM_CONFIG, false);
    decayNeeds(b, SIM_CONFIG, true);
    expect(b.needs.hunger).toBeCloseTo(a.needs.hunger, 5);
  });

  it("values stay clamped to 0..100 under repeated decay", () => {
    const npc = npcWith(100, 100);
    for (let i = 0; i < 500; i++) decayNeeds(npc, SIM_CONFIG, i % 2 === 0);
    for (const value of Object.values(npc.needs)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });
});

describe("night behavior signal", () => {
  it("the provider rests at night even when content", () => {
    const makeCtx = (isNight: boolean) => {
      const engine = SimulationEngine.createWorld({ name: "B", seed: 2 });
      engine.spawnNpc({ name: "Mira" });
      const snapshot = engine.exportSnapshot();
      const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
      if (!npc) throw new Error("no npc");
      return { ...buildDecisionContext(snapshot, npc, SIM_CONFIG), isNight };
    };
    const provider = new DeterministicDecisionProvider(0); // never idle without a reason
    expect(provider.decide(makeCtx(true)).purpose).toBe("rest");
    expect(provider.decide(makeCtx(false)).action).toBe("wander");
  });
});
