import { describe, expect, it } from "vitest";
import { DEFAULT_TRAITS, type NpcEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { SIM_CONFIG, SimulationEngine } from "@ai-civ/simulation";

function npcOf(engine: SimulationEngine): NpcEntity {
  const entity = engine.getEntity("npc-1");
  if (!entity || entity.kind !== "npc") throw new Error("npc-1 missing");
  return entity;
}

describe("needs: initialization", () => {
  it("spawns NPCs with bounded, seeded needs and traits", () => {
    const a = SimulationEngine.createWorld({ name: "A", seed: 5 });
    const b = SimulationEngine.createWorld({ name: "A", seed: 5 });
    a.spawnNpc({ name: "Mira" });
    b.spawnNpc({ name: "Mira" });

    const ma = npcOf(a);
    const mb = npcOf(b);
    for (const key of Object.keys(ma.needs) as (keyof typeof ma.needs)[]) {
      expect(ma.needs[key]).toBeGreaterThanOrEqual(0);
      expect(ma.needs[key]).toBeLessThanOrEqual(100);
      expect(ma.needs[key]).toBe(mb.needs[key]); // same seed => same interiority
    }
    expect(ma.traits).toEqual(mb.traits);
  });
});

describe("needs: decay over time", () => {
  it("hunger rises over time and all needs stay in bounds", () => {
    const engine = SimulationEngine.createWorld({
      name: "Decay",
      seed: 1,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnNpc({ name: "Mira" });
    const start = { ...npcOf(engine).needs };

    engine.advance(48); // two days of living
    const later = npcOf(engine);
    expect(later.needs.hunger).toBeGreaterThan(start.hunger);

    // Energy self-regulates now: NPCs rest when tired (P003), so urgency is
    // bounded rather than monotonically rising. It must never escape 0..100.
    for (const key of Object.keys(later.needs) as (keyof typeof later.needs)[]) {
      expect(later.needs[key]).toBeGreaterThanOrEqual(0);
      expect(later.needs[key]).toBeLessThanOrEqual(100);
    }
  });

  it("appetite trait scales hunger growth deterministically", () => {
    // Two NPCs identical except appetite; the glutton gets hungry faster.
    const engine = SimulationEngine.createWorld({
      name: "Traits",
      seed: 2,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnNpc({ name: "Glutton" });
    engine.spawnNpc({ name: "Ascetic" });
    npcOf(engine).traits.appetite = 1.6;
    (engine.getEntity("npc-2") as NpcEntity).traits.appetite = 0.4;

    engine.advance(40);
    expect(npcOf(engine).needs.hunger).toBeGreaterThan(
      (engine.getEntity("npc-2") as NpcEntity).needs.hunger,
    );
  });

  it("social drive scales social need growth", () => {
    const engine = SimulationEngine.createWorld({
      name: "Social",
      seed: 3,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnNpc({ name: "Extrovert" });
    engine.spawnNpc({ name: "Hermit" });
    npcOf(engine).traits = { socialDrive: 1.8, appetite: DEFAULT_TRAITS.appetite };
    (engine.getEntity("npc-2") as NpcEntity).traits = { socialDrive: 0.2, appetite: DEFAULT_TRAITS.appetite };

    engine.advance(30);
    expect(npcOf(engine).needs.social).toBeGreaterThan(
      (engine.getEntity("npc-2") as NpcEntity).needs.social,
    );
  });
});

describe("needs: rest restores energy through the action loop", () => {
  it("resting reduces energy urgency and completes the goal", () => {
    const engine = SimulationEngine.createWorld({
      name: "Rest",
      seed: 4,
      ticksPerDay: 24,
      decisionProvider: new DeterministicDecisionProvider(0), // never idle without a goal
    });
    engine.spawnNpc({ name: "Weary", position: { x: 20, y: 0, z: 20 } }); // far from food nodes
    const npc = npcOf(engine);
    npc.needs.energy = 90;

    engine.advance(60);
    const after = npcOf(engine);
    expect(after.needs.energy).toBeLessThan(90 - 10); // rested substantially
    const restGoals = after.goals.filter((g) => g.type === "satisfy_need" && g.target === "energy");
    expect(restGoals.length).toBeGreaterThan(0);
    expect(restGoals.some((g) => g.status === "completed")).toBe(true);
  });
});
