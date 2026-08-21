import { describe, expect, it } from "vitest";
import type { NpcEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { SIM_CONFIG, SimulationEngine, buildDecisionContext } from "@ai-civ/simulation";

function setupWorld(): SimulationEngine {
  const engine = SimulationEngine.createWorld({
    name: "Ctx",
    seed: 21,
    decisionProvider: new DeterministicDecisionProvider(),
  });
  // Cluster of entities near the NPC...
  for (let i = 0; i < 15; i++) {
    engine.spawnNpc({ name: `Neighbor ${i}`, position: { x: i * 0.5, y: 0, z: 1 } });
  }
  engine.spawnResourceNode({ name: "Grove", position: { x: 3, y: 0, z: 2 }, amountRemaining: 80 });
  // ...and one far away.
  engine.spawnResourceNode({ name: "Distant Isles", position: { x: 90, y: 0, z: -90 }, amountRemaining: 80 });
  return engine;
}

describe("decision context", () => {
  it("is bounded in every dimension", () => {
    const engine = setupWorld();
    const snapshot = engine.exportSnapshot();
    const mira = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
    if (!mira) throw new Error("no npc");

    // Stuff the NPC's interiority beyond all caps.
    mira.goals = Array.from({ length: 30 }, (_, i) => ({
      id: `g-${i}`,
      type: "explore" as const,
      priority: 0.5,
      status: "active" as const,
      createdAtTick: i,
    }));
    mira.memories = Array.from({ length: 100 }, (_, i) => ({
      id: `m-${i}`,
      tick: i,
      type: "test",
      summary: `memory ${i}`,
      importance: 0.5,
      relatedEntityIds: [],
    }));

    const ctx = buildDecisionContext(snapshot, mira, SIM_CONFIG);
    expect(ctx.nearbyEntities.length).toBeLessThanOrEqual(SIM_CONFIG.limits.maxNearbyEntitiesInContext);
    expect(ctx.knownEntities.length).toBeLessThanOrEqual(SIM_CONFIG.limits.maxKnownEntitiesInContext);
    expect(ctx.relevantMemories.length).toBeLessThanOrEqual(SIM_CONFIG.limits.maxRelevantMemoriesInContext);
    expect(ctx.recentWorldEvents.length).toBeLessThanOrEqual(SIM_CONFIG.limits.maxRecentWorldEventsInContext);
  });

  it("includes only perceivable entities as nearby", () => {
    const engine = setupWorld();
    const snapshot = engine.exportSnapshot();
    const npc = Object.values(snapshot.entities).find(
      (e): e is NpcEntity => e.kind === "npc",
    );
    if (!npc) throw new Error("no npc");
    const ctx = buildDecisionContext(snapshot, npc, SIM_CONFIG);

    expect(ctx.nearbyEntities.every((n) => n.distance <= SIM_CONFIG.perceptionRadius)).toBe(true);
    // Distant Isles must not appear nearby.
    expect(ctx.nearbyEntities.some((n) => n.name === "Distant Isles")).toBe(false);
    expect(ctx.nearbyEntities.some((n) => n.id === npc.id)).toBe(false);
  });

  it("reports needs sorted most-urgent first and current time", () => {
    const engine = SimulationEngine.createWorld({ name: "Ctx2", seed: 4 });
    engine.spawnNpc({ name: "Mira" });
    const snapshot = engine.exportSnapshot();
    const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
    if (!npc) throw new Error("no npc");
    npc.needs.hunger = 88;
    npc.needs.comfort = 12;

    const ctx = buildDecisionContext(snapshot, npc, SIM_CONFIG);
    expect(ctx.needsByUrgency[0]?.kind).toBe("hunger");
    expect(ctx.needsByUrgency[ctx.needsByUrgency.length - 1]?.kind).toBe("comfort");
    expect(ctx.tick).toBe(0);
    expect(ctx.day).toBeGreaterThanOrEqual(0);
  });

  it("never exposes the full world snapshot to providers (structural check)", () => {
    const engine = SimulationEngine.createWorld({ name: "Shape", seed: 8 });
    engine.spawnNpc({ name: "Mira" });
    const snapshot = engine.exportSnapshot();
    const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
    if (!npc) throw new Error("no npc");
    const ctx = buildDecisionContext(snapshot, npc, SIM_CONFIG);
    const keys = Object.keys(ctx).sort();
    expect(keys).toEqual([
      "activeGoals",
      "boundsRadius",
      "day",
      "isNight",
      "knownEntities",
      "nearbyEntities",
      "needsByUrgency",
      "recentWorldEvents",
      "relevantMemories",
      "self",
      "tick",
      "ticksPerDay",
    ]);
  });
});
