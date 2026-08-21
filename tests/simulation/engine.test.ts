import { describe, expect, it } from "vitest";
import { EventTypes } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { SimulationEngine } from "@ai-civ/simulation";

const provider = () => new DeterministicDecisionProvider();

describe("SimulationEngine.createWorld", () => {
  it("creates a world with deterministic identity", () => {
    const a = SimulationEngine.createWorld({ name: "Aurelia", seed: 42 });
    const b = SimulationEngine.createWorld({ name: "Aurelia", seed: 42 });
    expect(a.id).toBe(b.id);
    expect(a.getWorldState().time.tick).toBe(0);
  });

  it("emits a world-created event", () => {
    const engine = SimulationEngine.createWorld({ name: "Aurelia" });
    const events = engine.getRecentEvents(10);
    expect(events.some((e) => e.type === EventTypes.WorldCreated)).toBe(true);
  });
});

describe("SimulationEngine entities", () => {
  it("spawns NPCs with stable ids and emits spawn events", () => {
    const engine = SimulationEngine.createWorld({ name: "Aurelia", seed: 1 });
    const mira = engine.spawnNpc({ name: "Mira", position: { x: 1, y: 0, z: 2 }, ageYears: 30 });
    expect(mira.id).toBe("npc-1");
    expect(engine.getEntity("npc-1")?.name).toBe("Mira");

    const odo = engine.spawnNpc({ name: "Odo" });
    expect(odo.id).toBe("npc-2");
    expect(engine.getEntity("npc-3")).toBeUndefined();
    expect(engine.getRecentEvents(5).some((e) => e.subjectId === "npc-1")).toBe(true);
  });
});

describe("SimulationEngine.advance", () => {
  it("advances time tick by tick", () => {
    const engine = SimulationEngine.createWorld({ name: "Aurelia", seed: 1 });
    engine.advance(1);
    expect(engine.getWorldState().time.tick).toBe(1);
    engine.advance(5);
    expect(engine.getWorldState().time.tick).toBe(6);
  });

  it("rejects invalid tick counts", () => {
    const engine = SimulationEngine.createWorld({ name: "Aurelia", seed: 1 });
    expect(() => engine.advance(0)).toThrow();
    expect(() => engine.advance(-2)).toThrow();
    expect(() => engine.advance(1.5)).toThrow();
  });

  it("marks day starts as the world crosses them", () => {
    const engine = SimulationEngine.createWorld({
      name: "Aurelia",
      seed: 1,
      ticksPerDay: 24,
      decisionProvider: provider(),
    });
    engine.spawnNpc({ name: "Mira" });
    const result = engine.advance(26); // cross into day 2
    expect(result.newEvents.filter((e) => e.type === EventTypes.DayBegan)).toHaveLength(2);
    expect(engine.getRecentEvents(50).some((e) => e.description.includes("Day 2 begins"))).toBe(
      true,
    );
  });

  it("moves NPCs over time (decisions become actions)", () => {
    const engine = SimulationEngine.createWorld({
      name: "Aurelia",
      seed: 9,
      decisionProvider: provider(),
    });
    engine.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 } });
    engine.advance(60);
    const mira = engine.getEntity("npc-1");
    if (mira?.kind !== "npc") throw new Error("expected npc-1 to be an NPC");
    const moved =
      Math.abs(mira.position.x) > 0 || Math.abs(mira.position.z) > 0;
    expect(moved).toBe(true);
    expect(Math.hypot(mira.position.x, mira.position.z)).toBeLessThanOrEqual(48);
  });

  it("keeps the event log bounded", () => {
    const engine = SimulationEngine.createWorld({
      name: "Aurelia",
      seed: 1,
      maxEventLogSize: 10,
      decisionProvider: provider(),
    });
    engine.spawnNpc({ name: "Mira" });
    engine.advance(200);
    expect(engine.getWorldState().eventLog.length).toBeLessThanOrEqual(10);
    // ...while total emission count still grows.
    expect(engine.getWorldState().totalEventsEmitted).toBeGreaterThan(10);
  });
});

describe("determinism", () => {
  it("two worlds with equal seeds evolve identically", () => {
    const make = () => {
      const e = SimulationEngine.createWorld({
        name: "Twin",
        seed: 777,
        decisionProvider: new DeterministicDecisionProvider(),
      });
      e.spawnNpc({ name: "Mira", position: { x: 1, y: 0, z: 1 } });
      e.spawnNpc({ name: "Odo", position: { x: -1, y: 0, z: -1 } });
      return e;
    };
    const a = make();
    const b = make();
    for (let day = 0; day < 3; day++) {
      a.advance(24);
      b.advance(24);
    }
    expect(JSON.stringify(a.exportSnapshot())).toBe(JSON.stringify(b.exportSnapshot()));
  });

  it("worlds with different seeds diverge", () => {
    const make = (seed: number) => {
      const e = SimulationEngine.createWorld({
        name: "SeedTest",
        seed,
        decisionProvider: new DeterministicDecisionProvider(),
      });
      e.spawnNpc({ name: "Mira" });
      return e;
    };
    const a = make(1);
    const b = make(2);
    a.advance(48);
    b.advance(48);
    expect(JSON.stringify(a.exportSnapshot())).not.toBe(JSON.stringify(b.exportSnapshot()));
  });
});
