import { describe, expect, it } from "vitest";
import { createRngState } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import type { NpcDecisionContext } from "@ai-civ/simulation";
import { SimulationEngine } from "@ai-civ/simulation";

function contextFor(engine: SimulationEngine, npcId: string, tick: number): NpcDecisionContext {
  const world = engine.exportSnapshot();
  const npc = world.entities[npcId];
  if (!npc || npc.kind !== "npc") throw new Error(`missing npc ${npcId}`);
  return { world, npc, tick };
}

describe("DeterministicDecisionProvider", () => {
  it("always returns a well-formed decision", () => {
    const engine = SimulationEngine.createWorld({ name: "A", seed: 3 });
    engine.spawnNpc({ name: "Mira" });
    const provider = new DeterministicDecisionProvider();
    for (let tick = 1; tick <= 100; tick += 7) {
      const decision = provider.decide(contextFor(engine, "npc-1", tick));
      expect(["wander", "idle"]).toContain(decision.action);
      expect(decision.durationTicks).toBeGreaterThan(0);
    }
  });

  it("is deterministic for identical contexts", () => {
    const provider = new DeterministicDecisionProvider();
    const makeContext = () => {
      const engine = SimulationEngine.createWorld({ name: "A", seed: 3 });
      engine.spawnNpc({ name: "Mira" });
      return contextFor(engine, "npc-1", 12);
    };
    const a = provider.decide(makeContext());
    const b = provider.decide(makeContext());
    expect(a).toEqual(b);
  });

  it("respects its idle bias at the extremes", () => {
    const engine = SimulationEngine.createWorld({ name: "A", seed: 11 });
    engine.spawnNpc({ name: "Mira" });
    const alwaysIdle = new DeterministicDecisionProvider(1.01);
    const neverIdle = new DeterministicDecisionProvider(-0.01);
    for (let tick = 1; tick <= 50; tick++) {
      expect(alwaysIdle.decide(contextFor(engine, "npc-1", tick)).action).toBe("idle");
      expect(neverIdle.decide(contextFor(engine, "npc-1", tick)).action).toBe("wander");
    }
  });
});

describe("AI-less operation (failure tolerance)", () => {
  it("the built-in fallback keeps civilization running with no provider", () => {
    const engine = SimulationEngine.createWorld({ name: "NoAi", seed: 2 }); // no provider injected
    engine.spawnNpc({ name: "Mira" });
    engine.advance(48);
    const world = engine.getWorldState();
    expect(world.time.tick).toBe(48);
    expect(world.totalEventsEmitted).toBeGreaterThan(0);
    // NPCs idle but the world still lives: day events occurred.
    expect(world.eventLog.some((e) => e.type === "day-began")).toBe(true);
  });

  it("rng state survives snapshot export for later restoration", () => {
    const engine = SimulationEngine.createWorld({ name: "RngTest", seed: 8 });
    const snapshot = engine.exportSnapshot();
    expect(snapshot.rngState.s).toBe(createRngState(8).s);
  });
});
