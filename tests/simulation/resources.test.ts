import { describe, expect, it } from "vitest";
import type { ResourceNodeEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import {
  SIM_CONFIG,
  SimulationEngine,
  consumeResource,
  fillFraction,
  regrowResources,
} from "@ai-civ/simulation";

function makeNode(amount = 100, capacity = 100): ResourceNodeEntity {
  return {
    id: "node-1",
    kind: "resource-node",
    name: "Grove",
    position: { x: 0, y: 0, z: 0 },
    createdAtTick: 0,
    tags: [],
    resourceType: "food",
    amountRemaining: amount,
    capacity,
  };
}

describe("resource consumption", () => {
  it("consumes available amounts and clamps at zero", () => {
    const node = makeNode(30);
    expect(consumeResource(node, 20)).toBe(20);
    expect(node.amountRemaining).toBe(10);
    expect(consumeResource(node, 20)).toBe(10); // partial: only what remains
    expect(node.amountRemaining).toBe(0);
    expect(consumeResource(node, 5)).toBe(0); // nothing left
    expect(node.amountRemaining).toBe(0);
  });

  it("rejects nonsensical amounts without state changes", () => {
    const node = makeNode(50);
    expect(consumeResource(node, -5)).toBe(0);
    expect(consumeResource(node, 0)).toBe(0);
    expect(node.amountRemaining).toBe(50);
  });
});

describe("resource regeneration", () => {
  it("regrows drained food toward capacity through the live loop", () => {
    const engine = SimulationEngine.createWorld({
      name: "Regrow",
      seed: 1,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnResourceNode({ name: "Grove", position: { x: 40, y: 0, z: 40 }, amountRemaining: 100 }); // unreachable
    // Drain it (capacity stays 100): simulate heavy foraging.
    const node = engine.getEntity("node-1");
    if (!node || node.kind !== "resource-node") throw new Error("node missing");
    node.amountRemaining = 10;

    engine.advance(240); // ten days of quiet regrowth

    const after = engine.getEntity("node-1");
    if (!after || after.kind !== "resource-node") throw new Error("node missing");
    expect(after.amountRemaining).toBeGreaterThan(10);
    expect(after.amountRemaining).toBeLessThanOrEqual(100);
  });

  it("never exceeds capacity", () => {
    const engine = SimulationEngine.createWorld({
      name: "Cap",
      seed: 2,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnResourceNode({ name: "Tiny", position: { x: 40, y: 0, z: 40 }, amountRemaining: 99 });
    engine.advance(200);
    const node = Object.values(engine.getWorldState().entities).find(
      (e): e is ResourceNodeEntity => e.kind === "resource-node",
    );
    if (!node) throw new Error("node missing");
    expect(node.amountRemaining).toBeLessThanOrEqual((node.capacity ?? 0) + 0.0001);
  });

  it("finite resource types never regenerate", () => {
    const engine = SimulationEngine.createWorld({
      name: "Finite",
      seed: 3,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnResourceNode({ name: "Stone Pit", position: { x: 40, y: 0, z: 40 }, resourceType: "stone", amountRemaining: 40 });
    engine.spawnNpc({ name: "Far Away", position: { x: 0, y: 0, z: 0 } });
    engine.advance(240);
    const stone = Object.values(engine.getWorldState().entities).find(
      (e): e is ResourceNodeEntity => e.kind === "resource-node" && e.resourceType === "stone",
    );
    if (!stone) throw new Error("stone missing");
    expect(stone.amountRemaining).toBe(40);
  });

  it("batches growth on the configured interval only", () => {
    // Interval 4: growth applies only on ticks divisible by 4, at rate x interval.
    const cfg = {
      ...SIM_CONFIG,
      regrowthPerTick: { crystal: 2 },
      regrowthIntervalTicks: 4,
    } as unknown as typeof SIM_CONFIG;
    const world = {
      time: { tick: 0, ticksPerDay: 24 },
      entities: {
        "node-1": { ...makeNode(0, 100), resourceType: "crystal", amountRemaining: 0 },
      },
    } as unknown as Parameters<typeof regrowResources>[0];

    for (let tick = 1; tick <= 8; tick++) {
      world.time = { ...world.time, tick };
      regrowResources(world, cfg, tick);
      const entity = world.entities["node-1"] as ResourceNodeEntity;
      if (tick % 4 !== 0) expect(entity.amountRemaining).toBe(tick < 4 ? 0 : 8);
      else if (tick === 4) expect(entity.amountRemaining).toBe(8); // rate 2 x interval 4
      else if (tick === 8) expect(entity.amountRemaining).toBe(16);
    }
  });
});

describe("fill fraction", () => {
  it("reports 0..1 fill for UI scaling", () => {
    expect(fillFraction(makeNode(50, 100))).toBeCloseTo(0.5, 5);
    expect(fillFraction(makeNode(0, 100))).toBe(0);
    expect(fillFraction(makeNode(120, 100))).toBe(1); // clamped
  });
});
