import { describe, expect, it } from "vitest";
import type { NpcEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import {
  SIM_CONFIG,
  SimulationEngine,
  buildDecisionContext,
  observeEnvironment,
} from "@ai-civ/simulation";

/**
 * Builds a real bounded DecisionContext through the production pipeline
 * (observe -> build), optionally overriding needs on a snapshot copy so we
 * can stage interiority states without waiting for decay.
 */
function contextFor(
  setup: (engine: SimulationEngine) => void,
  overrides?: {
    needs?: Partial<NpcEntity["needs"]>;
    goals?: NpcEntity["goals"];
  },
): ReturnType<typeof buildDecisionContext> {
  const engine = SimulationEngine.createWorld({
    name: "Ctx",
    seed: 3,
    decisionProvider: new DeterministicDecisionProvider(),
  });
  setup(engine);
  const snapshot = engine.exportSnapshot();
  const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
  if (!npc) throw new Error("no npc in fixture");
  // Stage interiority BEFORE building context — activeGoals is computed by
  // the builder, not live-linked to the entity.
  if (overrides?.needs) Object.assign(npc.needs, overrides.needs);
  if (overrides?.goals) npc.goals.push(...overrides.goals);
  return buildDecisionContext(snapshot, npc, SIM_CONFIG);
}

function goal(target: "hunger" | "energy" | "social", id: string): NpcEntity["goals"][number] {
  return { id, type: "satisfy_need", target, priority: 0.9, status: "active", createdAtTick: 1 };
}

describe("DeterministicDecisionProvider (heuristic-v2)", () => {
  it("searches (wanders) when hungry but ignorant of food sources", () => {
    const provider = new DeterministicDecisionProvider();
    const ctx = contextFor(
      (e) => e.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 } }),
      { needs: { hunger: 80 }, goals: [goal("hunger", "g-1")] },
    );

    const decision = provider.decide(ctx);
    expect(decision.action).toBe("wander");
    expect(decision.reason).toContain("knows no food source");
  });

  it("travels to food it knows about", () => {
    const engine = SimulationEngine.createWorld({
      name: "Food",
      seed: 5,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnResourceNode({ name: "Berry Grove", position: { x: 30, y: 0, z: 0 }, amountRemaining: 100 });
    engine.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 } });

    const snapshot = engine.exportSnapshot();
    const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
    if (!npc) throw new Error("no npc");
    // NPC has learned about the grove (mental map), even though far away now.
    npc.knowledge.push({
      id: "k-node-1-provides",
      learnedAtTick: 1,
      subject: "node-1",
      predicate: "provides",
      object: "food",
    });
    npc.needs.hunger = 80;
    npc.goals.push({
      id: "g-1",
      type: "satisfy_need",
      target: "hunger",
      priority: 0.9,
      status: "active",
      createdAtTick: 1,
    });

    const provider = new DeterministicDecisionProvider();
    const a = provider.decide(buildDecisionContext(snapshot, npc, SIM_CONFIG));
    const b = provider.decide(buildDecisionContext(snapshot, npc, SIM_CONFIG));
    expect(a.action).toBe("travel_to_entity");
    expect(a.purpose).toBe("eat");
    expect(a.targetEntityId).toBe("node-1");
    expect(a.goalId).toBe("g-1");
    expect(b).toEqual(a);
  });

  it("rests when energy urgency is high", () => {
    const provider = new DeterministicDecisionProvider(0); // never idle without a reason
    const ctx = contextFor((e) => e.spawnNpc({ name: "Mira" }), {
      needs: { energy: 85 },
      goals: [goal("energy", "g-9")],
    });
    const decision = provider.decide(ctx);
    expect(decision.action).toBe("idle");
    expect(decision.purpose).toBe("rest");
    expect(decision.durationTicks).toBeGreaterThan(0);
    expect(decision.goalId).toBe("g-9");
  });

  it("socializes with a nearby NPC when lonely", () => {
    const engine = SimulationEngine.createWorld({
      name: "Soc",
      seed: 7,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 } });
    engine.spawnNpc({ name: "Odo", position: { x: 3, y: 0, z: 0 } });

    const snapshot = engine.exportSnapshot();
    const mira = Object.values(snapshot.entities).find((e): e is NpcEntity => e.name === "Mira");
    if (!mira) throw new Error("no Mira");
    mira.needs.social = 75;
    mira.goals.push({
      id: "g-2",
      type: "satisfy_need",
      target: "social",
      priority: 0.7,
      status: "active",
      createdAtTick: 1,
    });

    const provider = new DeterministicDecisionProvider();
    const decision = provider.decide(buildDecisionContext(snapshot, mira, SIM_CONFIG));
    expect(decision.action).toBe("travel_to_entity");
    expect(decision.purpose).toBe("socialize");
    expect(decision.reason).toContain("Odo");
  });

  it("is deterministic for identical contexts and order-independent across NPCs", () => {
    const make = () => {
      const engine = SimulationEngine.createWorld({ name: "D", seed: 11 });
      engine.spawnNpc({ name: "Mira" });
      return engine.exportSnapshot();
    };
    const provider = new DeterministicDecisionProvider(0.4);
    const s1 = make();
    const s2 = make();
    const n1 = Object.values(s1.entities).find((e): e is NpcEntity => e.kind === "npc") as NpcEntity;
    const n2 = Object.values(s2.entities).find((e): e is NpcEntity => e.kind === "npc") as NpcEntity;
    expect(provider.decide(buildDecisionContext(s1, n1, SIM_CONFIG))).toEqual(
      provider.decide(buildDecisionContext(s2, n2, SIM_CONFIG)),
    );
  });

  it("observation learns visible food sources that later drive travel", () => {
    const engine = SimulationEngine.createWorld({
      name: "Learn",
      seed: 13,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    engine.spawnResourceNode({ name: "Berry Grove", position: { x: 5, y: 0, z: 0 }, amountRemaining: 100 });
    engine.spawnNpc({ name: "Mira", position: { x: 2, y: 0, z: 0 } });

    const snapshot = engine.exportSnapshot();
    const npc = Object.values(snapshot.entities).find((e): e is NpcEntity => e.kind === "npc");
    if (!npc) throw new Error("no npc");
    npc.needs.hunger = 90;
    npc.goals.push({
      id: "g-1",
      type: "satisfy_need",
      target: "hunger",
      priority: 1,
      status: "active",
      createdAtTick: 1,
    });

    observeEnvironment(npc, snapshot, SIM_CONFIG);
    const provider = new DeterministicDecisionProvider();
    const decision = provider.decide(buildDecisionContext(snapshot, npc, SIM_CONFIG));
    expect(decision.action).toBe("travel_to_entity");
    expect(decision.targetEntityId).toBe("node-1");
  });
});
