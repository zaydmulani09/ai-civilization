import { clampNeed, type Goal, type NeedKind, type NpcEntity, type NpcNeeds } from "@ai-civ/shared";
import type { SimConfig } from "./config.js";

/**
 * Goal system (P002): generation from needs, live reprioritization,
 * auto-completion on satisfaction, expiry, and bounded retention.
 *
 * Deliberately NOT a planner: goals say *what matters*, the decision
 * provider says *what to do about it*. No duplicate active goals per target.
 */

export interface GoalSystemConfig {
  thresholds: SimConfig["thresholds"];
  needWeights: Record<NeedKind, number>;
  maxActiveGoals: number;
  maxGoalsRetained: number;
}

/**
 * Full goal maintenance pass for one NPC at a decision point:
 * 1. complete satisfied goals, 2. expire stale ones,
 * 3. generate goals for urgent unmet needs, 4. recompute priorities,
 * 5. prune history beyond the retention cap.
 */
export function updateGoals(npc: NpcEntity, tick: number, cfg: GoalSystemConfig): void {
  completeSatisfiedGoals(npc, tick, cfg.thresholds.satisfied);
  expireStaleGoals(npc, tick);
  generateGoalsFromNeeds(npc, tick, cfg);
  reprioritizeGoals(npc, cfg);
  pruneGoalHistory(npc, cfg.maxGoalsRetained);
}

function completeSatisfiedGoals(npc: NpcEntity, tick: number, satisfiedThreshold: number): void {
  for (const goal of npc.goals) {
    if (goal.status !== "active" || goal.type !== "satisfy_need") continue;
    const target = goal.target as NeedKind | undefined;
    if (!target) continue;
    if (npc.needs[target] <= satisfiedThreshold) {
      goal.status = "completed";
      goal.resolvedAtTick = tick;
    }
  }
}

function expireStaleGoals(npc: NpcEntity, tick: number): void {
  for (const goal of npc.goals) {
    if (
      goal.status === "active" &&
      goal.expiresAtTick !== undefined &&
      goal.expiresAtTick < tick
    ) {
      goal.status = "abandoned";
      goal.resolvedAtTick = tick;
    }
  }
}

/** Satisfy-need goals exist at most once per (type,target) in active state. */
function generateGoalsFromNeeds(npc: NpcEntity, tick: number, cfg: GoalSystemConfig): void {
  const activeTargets = new Set(
    npc.goals.filter((g) => g.status === "active").map((g) => g.type === "explore" ? "explore" : g.target),
  );
  const activeCount = npc.goals.filter((g) => g.status === "active").length;

  // Purpose is served by a generic explore goal; everything else by satisfy_need.
  const candidates: { kind: NeedKind | "explore"; value: number }[] = [];
  for (const [kind, value] of Object.entries(npc.needs) as [NeedKind, number][]) {
    if (kind !== "purpose") candidates.push({ kind, value });
  }
  candidates.push({ kind: "explore", value: npc.needs.purpose });

  let slots = Math.max(0, cfg.maxActiveGoals - activeCount);
  // Most urgent first so scarce slots go to what hurts most.
  candidates.sort((a, b) => b.value - a.value);
  for (const candidate of candidates) {
    if (slots <= 0) break;
    if (candidate.value < cfg.thresholds.urgent) continue;
    const dedupeKey = candidate.kind === "explore" ? "explore" : candidate.kind;
    if (activeTargets.has(dedupeKey)) continue;

    const goal: Goal =
      candidate.kind === "explore"
        ? {
            id: mintGoalId(npc),
            type: "explore",
            priority: computePriority("purpose", candidate.value, cfg),
            status: "active",
            createdAtTick: tick,
          }
        : {
            id: mintGoalId(npc),
            type: "satisfy_need",
            target: candidate.kind,
            priority: computePriority(candidate.kind, candidate.value, cfg, npc.traits.socialDrive),
            status: "active",
            createdAtTick: tick,
          };
    npc.goals.push(goal);
    activeTargets.add(dedupeKey);
    slots -= 1;
  }
}

export function computePriority(
  need: NeedKind,
  value: number,
  cfg: GoalSystemConfig,
  /** Trait scaling: social priority rises with the NPC's social drive. */
  socialDrive = 1,
): number {
  const urgency = Math.max(0, Math.min(1, (value - cfg.thresholds.urgent) / (100 - cfg.thresholds.urgent)));
  const criticalBoost = value >= cfg.thresholds.critical ? 0.25 : 0;
  const traitScale = need === "social" ? 0.6 + 0.6 * socialDrive : 1;
  return Math.min(1, cfg.needWeights[need] * urgency + criticalBoost);
}

function reprioritizeGoals(npc: NpcEntity, cfg: GoalSystemConfig): void {
  for (const goal of npc.goals) {
    if (goal.status !== "active") continue;
    if (goal.type === "explore") {
      goal.priority = computePriority("purpose", npc.needs.purpose, cfg);
    } else if (goal.target) {
      goal.priority = computePriority(goal.target, npc.needs[goal.target], cfg, npc.traits.socialDrive);
    }
  }
}

/** Removes resolved goals beyond the retained-history cap, oldest-resolved first. */
function pruneGoalHistory(npc: NpcEntity, maxRetained: number): void {
  if (npc.goals.length <= maxRetained) return;
  const resolved = npc.goals
    .filter((g) => g.status !== "active")
    .sort((a, b) => (a.resolvedAtTick ?? 0) - (b.resolvedAtTick ?? 0));
  const toRemove = new Set(resolved.slice(0, npc.goals.length - maxRetained).map((g) => g.id));
  npc.goals = npc.goals.filter((g) => !toRemove.has(g.id));
}

function mintGoalId(npc: NpcEntity): string {
  npc.goalCounter += 1;
  return `g-${npc.goalCounter}`;
}

/** Marks a goal completed and returns true if it existed and was active. */
export function completeGoal(npc: NpcEntity, goalId: string | undefined, tick: number): boolean {
  if (!goalId) return false;
  const goal = npc.goals.find((g) => g.id === goalId && g.status === "active");
  if (!goal) return false;
  goal.status = "completed";
  goal.resolvedAtTick = tick;
  return true;
}

/** Abandons a goal (e.g. its plan became impossible). */
export function abandonGoal(npc: NpcEntity, goalId: string | undefined, tick: number): boolean {
  if (!goalId) return false;
  const goal = npc.goals.find((g) => g.id === goalId && g.status === "active");
  if (!goal) return false;
  goal.status = "abandoned";
  goal.resolvedAtTick = tick;
  return true;
}

/** Convenience for tests/tools: highest-priority active goal (stable tiebreak by id). */
export function topActiveGoal(npc: Readonly<NpcEntity>): Goal | undefined {
  return [...npc.goals]
    .filter((g) => g.status === "active")
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
}

export function needValue(needs: NpcNeeds, kind: NeedKind): number {
  return clampNeed(needs[kind]);
}
