import { describe, expect, it } from "vitest";
import type { Goal, NpcEntity } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import {
  SIM_CONFIG,
  SimulationEngine,
  completeGoal,
  topActiveGoal,
  updateGoals,
} from "@ai-civ/simulation";

function goalCfg() {
  return {
    thresholds: SIM_CONFIG.thresholds,
    needWeights: SIM_CONFIG.needWeights,
    maxActiveGoals: SIM_CONFIG.limits.maxActiveGoalsPerNpc,
    maxGoalsRetained: SIM_CONFIG.limits.maxGoalsRetainedPerNpc,
  };
}

function freshNpc(): NpcEntity {
  const engine = SimulationEngine.createWorld({ name: "G", seed: 1 });
  engine.spawnNpc({ name: "Mira" });
  return structuredClone(engine.exportSnapshot().entities["npc-1"] as NpcEntity);
}

describe("goal generation", () => {
  it("generates a satisfy_need goal when a need crosses the urgent threshold", () => {
    const npc = freshNpc();
    npc.needs.hunger = 70;
    updateGoals(npc, 10, goalCfg());
    const hungerGoal = npc.goals.find((g) => g.type === "satisfy_need" && g.target === "hunger");
    expect(hungerGoal?.status).toBe("active");
    expect(hungerGoal?.createdAtTick).toBe(10);
  });

  it("does not generate duplicate active goals for the same need", () => {
    const npc = freshNpc();
    npc.needs.hunger = 70;
    updateGoals(npc, 10, goalCfg());
    updateGoals(npc, 11, goalCfg());
    updateGoals(npc, 12, goalCfg());
    expect(npc.goals.filter((g) => g.target === "hunger" && g.status === "active")).toHaveLength(1);
  });

  it("respects the urgent threshold and generates nothing below it", () => {
    const npc = freshNpc();
    for (const key of Object.keys(npc.needs) as (keyof typeof npc.needs)[]) npc.needs[key] = 30;
    updateGoals(npc, 5, goalCfg());
    expect(npc.goals.filter((g) => g.status === "active")).toHaveLength(0);
  });
});

describe("goal prioritization", () => {
  it("ranks more urgent needs higher and saturates at 1 for critical top-weight needs", () => {
    const cfg = goalCfg();
    const calm = freshNpc();
    const critical = freshNpc();
    calm.needs.hunger = 65; // urgency (65-60)/40 = 0.125
    critical.needs.hunger = 95; // urgency 0.875 + critical boost 0.25 -> clamped
    updateGoals(calm, 1, cfg);
    updateGoals(critical, 1, cfg);
    const a = topActiveGoal(calm)?.priority ?? 0;
    const b = topActiveGoal(critical)?.priority ?? 0;
    expect(a).toBeCloseTo(0.125, 5);
    expect(b).toBe(1); // weight*urgency + boost exceeds the 0..1 priority scale
    expect(b).toBeGreaterThan(a);
  });

  it("reprioritizes live as needs change", () => {
    const npc = freshNpc();
    npc.needs.hunger = 80;
    updateGoals(npc, 1, goalCfg());
    const before = topActiveGoal(npc)?.priority ?? 0;
    npc.needs.hunger = 95;
    updateGoals(npc, 2, goalCfg());
    expect((topActiveGoal(npc)?.priority ?? 0)).toBeGreaterThan(before);
  });
});

describe("goal completion & lifecycle", () => {
  it("auto-completes goals when the underlying need is satisfied", () => {
    const npc = freshNpc();
    npc.needs.social = 75;
    updateGoals(npc, 1, goalCfg());
    expect(topActiveGoal(npc)?.target).toBe("social");

    npc.needs.social = 15; // satisfied
    updateGoals(npc, 2, goalCfg());
    const socialGoal = npc.goals.find((g) => g.target === "social");
    expect(socialGoal?.status).toBe("completed");
    expect(socialGoal?.resolvedAtTick).toBe(2);
  });

  it("completeGoal marks only the matching active goal", () => {
    const npc = freshNpc();
    npc.goals.push({
      id: "g-1",
      type: "satisfy_need",
      target: "hunger",
      priority: 0.9,
      status: "active",
      createdAtTick: 0,
    });
    expect(completeGoal(npc, "g-1", 4)).toBe(true);
    expect(completeGoal(npc, "g-1", 5)).toBe(false); // already completed
    expect(completeGoal(npc, undefined, 5)).toBe(false);
  });

  it("abandons expired goals deterministically", () => {
    const npc = freshNpc();
    npc.goals.push({
      id: "g-x",
      type: "explore",
      priority: 0.5,
      status: "active",
      createdAtTick: 0,
      expiresAtTick: 10,
    });
    updateGoals(npc, 11, goalCfg());
    expect(npc.goals[0]?.status).toBe("abandoned");
  });
});

describe("goal retention", () => {
  it("prunes resolved history beyond the cap while keeping actives", () => {
    const npc = freshNpc();
    const base: Omit<Goal, "id"> = {
      type: "explore",
      priority: 0.3,
      status: "completed",
      createdAtTick: 0,
      resolvedAtTick: 1,
    };
    for (let i = 0; i < 40; i++) {
      npc.goals.push({ ...base, id: `g-h${i}`, resolvedAtTick: i });
    }
    npc.goals.push({
      id: "g-active",
      type: "satisfy_need",
      target: "hunger",
      priority: 0.8,
      status: "active",
      createdAtTick: 50,
    });
    updateGoals(npc, 60, goalCfg());

    expect(npc.goals.length).toBeLessThanOrEqual(SIM_CONFIG.limits.maxGoalsRetainedPerNpc);
    expect(npc.goals.some((g) => g.id === "g-active" && g.status === "active")).toBe(true);
  });
});
