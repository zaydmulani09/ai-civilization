import { describe, expect, it } from "vitest";
import type { Entity, Memory, NpcEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import {
  SIM_CONFIG,
  SimulationEngine,
  applyRetention,
  observeEnvironment,
  rankMemoriesByRelevance,
  recordMemory,
} from "@ai-civ/simulation";

function freshNpc(): NpcEntity {
  const engine = SimulationEngine.createWorld({ name: "M", seed: 1 });
  engine.spawnNpc({ name: "Mira" });
  return structuredClone(engine.exportSnapshot().entities["npc-1"] as NpcEntity);
}

function firstNpcOf(snapshot: { entities: Record<string, Entity> }): NpcEntity {
  const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
  if (!npc) throw new Error("no npc in snapshot");
  return structuredClone(npc);
}

function mem(id: string, tick: number, importance: number): Omit<Memory, "id"> {
  return { tick, type: "test", summary: id, importance, relatedEntityIds: [] };
}

describe("memory recording", () => {
  it("mints deterministic ids and appends in order", () => {
    const npc = freshNpc();
    const a = recordMemory(npc, mem("first", 5, 0.5));
    const b = recordMemory(npc, mem("second", 9, 0.5));
    expect(a.id).toBe("m-1");
    expect(b.id).toBe("m-2");
    expect(npc.memories.map((m) => m.summary)).toEqual(["first", "second"]);
  });

  it("ranks by importance blended with recency", () => {
    const npc = freshNpc();
    recordMemory(npc, mem("old-vivid", 10, 0.9));
    recordMemory(npc, mem("recent-dull", 100, 0.2));
    recordMemory(npc, mem("recent-vivid", 100, 0.8));
    const ranked = rankMemoriesByRelevance(npc.memories, 110);
    expect(ranked[0]?.summary).toBe("recent-vivid");
  });
});

describe("memory retention", () => {
  it("keeps vivid memories beyond the cap and forgets oldest dullest first", () => {
    const memories: Memory[] = [];
    for (let i = 0; i < 40; i++) {
      memories.push({ ...mem(`dull-${i}`, i, 0.3), id: `m-${i}` });
    }
    memories.push({ ...mem("trauma", 5, 0.95), id: "m-vivid" });

    // 41 total, cap 32: one slot goes to the protected vivid memory, so only
    // 31 of the 40 dull ones survive => 9 forgotten.
    const forgotten = applyRetention(memories, { maxMemories: 32, vividImportance: 0.75 });
    expect(forgotten).toBe(9);
    // Vivid survived even though it is among the oldest.
    expect(memories.some((m) => m.summary === "trauma")).toBe(true);
    expect(memories.length).toBe(32);
    // Forgotten ones are the earliest dull memories.
    expect(memories.some((m) => m.summary === "dull-0")).toBe(false);
    expect(memories.some((m) => m.summary === `dull-${39}`)).toBe(true);
  });

  it("is deterministic across runs", () => {
    const build = () => {
      const list: Memory[] = [];
      for (let i = 0; i < 50; i++) list.push({ ...mem(`m${i}`, (i * 7) % 50, (i % 5) * 0.15), id: `m-${i}` });
      applyRetention(list, { maxMemories: 20, vividImportance: 0.75 });
      return list.map((m) => m.id);
    };
    expect(build()).toEqual(build());
  });

  it("caps live NPC memory growth through the engine loop", () => {
    const engine = SimulationEngine.createWorld({
      name: "Cap",
      seed: 9,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnResourceNode({ name: "Berry Grove", position: { x: 4, y: 0, z: 4 }, amountRemaining: 500 });
    engine.spawnNpc({ name: "Busy", position: { x: 0, y: 0, z: 0 } });
    engine.advance(400);
    expect(
      Object.values(engine.getWorldState().entities)
        .filter((e): e is NpcEntity => e.kind === "npc")
        .every((n) => n.memories.length <= SIM_CONFIG.limits.maxMemoriesPerNpc),
    ).toBe(true);
  });
});

describe("knowledge", () => {
  it("observation learns food sources within perception radius only", () => {
    const engine = SimulationEngine.createWorld({ name: "K", seed: 2 });
    engine.spawnResourceNode({ name: "Near Grove", position: { x: 6, y: 0, z: 0 }, amountRemaining: 50 });
    engine.spawnResourceNode({ name: "Far Orchard", position: { x: 60, y: 0, z: 0 }, amountRemaining: 50 });
    engine.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 } });
    const snapshot = engine.exportSnapshot();
    const npc = firstNpcOf(snapshot);

    observeEnvironment(npc, snapshot, SIM_CONFIG);
    expect(npc.knowledge).toHaveLength(1);
    expect(npc.knowledge[0]?.predicate).toBe("provides");
    expect(npc.knowledge[0]?.object).toBe("food");
    expect(npc.knowledge[0]?.subject).not.toBe("node-2"); // far node unseen
  });

  it("upserts facts instead of duplicating them", () => {
    const engine = SimulationEngine.createWorld({ name: "K", seed: 3 });
    engine.spawnResourceNode({ name: "Grove", position: { x: 5, y: 0, z: 0 }, amountRemaining: 10 });
    engine.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 } });
    const snapshot = engine.exportSnapshot();
    const npc = firstNpcOf(snapshot);

    observeEnvironment(npc, snapshot, SIM_CONFIG);
    observeEnvironment(npc, snapshot, SIM_CONFIG);
    expect(npc.knowledge.filter((k) => k.predicate === "provides")).toHaveLength(1);
    expect(npc.knowledge).toHaveLength(1);
  });
});
