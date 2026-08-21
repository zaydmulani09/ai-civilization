import { createRng, createRngState, type Goal } from "@ai-civ/shared";
import {
  findFoodTarget,
  findRestTarget,
  type DecisionContext,
  type DecisionProvider,
  type NpcDecision,
} from "@ai-civ/simulation";

/**
 * Deterministic heuristic decision provider ("heuristic-v2").
 *
 * Reads only the bounded DecisionContext: needs -> active goals -> mental
 * map (knowledge) -> nearby entities. No LLM, no network, no cost — and it
 * is fully deterministic: same context => same decision, always.
 *
 * Priority order mirrors goal priority; ties break by goal id for stability.
 */
export class DeterministicDecisionProvider implements DecisionProvider {
  readonly id = "heuristic-v2";

  constructor(
    /** Bias toward idling when nothing is urgent (0 = never idle, 1 = almost always). */
    private readonly idleBias = 0.4,
  ) {}

  decide(context: DecisionContext): NpcDecision {
    const rng = createRng(createRngState(this.seedFor(context.self.id, context.tick)));
    const topGoal = pickTopGoal(context.activeGoals);

    if (!topGoal) {
      // At night, sensible people stay put unless something urgent drives them.
      if (context.isNight || rng.next() < this.idleBias) {
        return { action: "idle", purpose: context.isNight ? "rest" : "none", durationTicks: 6, reason: context.isNight ? "night; settling in" : "content" };
      }
      return { action: "wander", purpose: "explore", durationTicks: Number.MAX_SAFE_INTEGER, reason: "curious" };
    }

    switch (topGoal.type) {
      case "explore":
        // Night exploration invites trouble; postpone it.
        if (context.isNight) {
          return { action: "idle", purpose: "rest", durationTicks: 6, goalId: topGoal.id, reason: "too dark to explore" };
        }
        return {
          action: "wander",
          purpose: "explore",
          durationTicks: Number.MAX_SAFE_INTEGER,
          goalId: topGoal.id,
          reason: "seeking purpose through exploration",
        };
      case "satisfy_need":
        return this.satisfy(topGoal.target as string, context, topGoal.id);
    }
  }

  private satisfy(
    need: string,
    context: DecisionContext,
    goalId: string | undefined,
  ): NpcDecision {
    switch (need) {
      case "hunger": {
        const food = findFoodTarget(context);
        if (food) {
          return {
            action: "travel_to_entity",
            purpose: "eat",
            durationTicks: Number.MAX_SAFE_INTEGER,
            targetEntityId: food.id,
            goalId,
            reason: `hungry; heading to ${food.name}`,
          };
        }
        return {
          action: "wander",
          purpose: "explore",
          durationTicks: Number.MAX_SAFE_INTEGER,
          goalId,
          reason: "hungry but knows no food source; searching",
        };
      }
      case "energy": {
        // Prefer a proper bed/campfire when the mental map knows one.
        const restSpot = findRestTarget(context);
        if (restSpot) {
          const alreadyThere =
            Math.hypot(
              restSpot.position.x - context.self.position.x,
              restSpot.position.z - context.self.position.z,
            ) < 2;
          if (!alreadyThere) {
            return {
              action: "travel_to_entity",
              purpose: "rest",
              durationTicks: Number.MAX_SAFE_INTEGER,
              targetEntityId: restSpot.id,
              goalId,
              reason: `exhausted; heading to ${restSpot.name} to sleep`,
            };
          }
        }
        const ticks = Math.max(4, Math.ceil((context.self.needs.energy - 8) / 3));
        return { action: "idle", purpose: "rest", durationTicks: ticks, goalId, reason: "exhausted; resting" };
      }
      case "social": {
        const companion = context.nearbyEntities.find((n) => n.kind === "npc");
        if (companion) {
          return {
            action: "travel_to_entity",
            purpose: "socialize",
            durationTicks: Number.MAX_SAFE_INTEGER,
            targetEntityId: companion.id,
            goalId,
            reason: `lonely; seeking out ${companion.name}`,
          };
        }
        return {
          action: "wander",
          purpose: "none",
          durationTicks: Number.MAX_SAFE_INTEGER,
          goalId,
          reason: "lonely; looking for company",
        };
      }
      case "safety":
        return { action: "idle", purpose: "rest", durationTicks: 4, goalId, reason: "uneasy; staying put" };
      case "comfort":
        return { action: "idle", purpose: "rest", durationTicks: 5, goalId, reason: "uncomfortable; taking it easy" };
      default:
        return { action: "wander", purpose: "explore", durationTicks: Number.MAX_SAFE_INTEGER, goalId, reason: "unfulfilled" };
    }
  }

  /**
   * Per-NPC, per-decision-point stream derived from identity + tick.
   * Order-independent: one NPC's choice never shifts another's RNG stream.
   */
  private seedFor(npcId: string, tick: number): number {
    return ((hashString(npcId) ^ Math.imul(tick + 1, 0x9e3779b1)) >>> 0);
  }
}

/** Highest-priority active goal; stable id tiebreak keeps choices deterministic. */
function pickTopGoal(goals: readonly Goal[]): Goal | undefined {
  return [...goals].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
}

function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
