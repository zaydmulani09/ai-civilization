import { createRng, createRngState, type NpcEntity } from "@ai-civ/shared";
import type { DecisionProvider, NpcDecision, NpcDecisionContext } from "@ai-civ/simulation";

/**
 * Deterministic heuristic decision provider ("heuristic-v1").
 *
 * This proves the AI seam end-to-end without any LLM dependency:
 * same world seed + same tick => same decisions => same civilization.
 * Later prompts add LLM-backed providers implementing the identical port,
 * with this one remaining as the always-available fallback.
 */
export class DeterministicDecisionProvider implements DecisionProvider {
  readonly id = "heuristic-v1";

  constructor(
    /** Higher restfulness => more idling. Kept configurable for future tuning/tuning tests. */
    private readonly idleBias = 0.4,
  ) {}

  decide(context: NpcDecisionContext): NpcDecision {
    const rng = createRng(createRngState(this.seedFor(context.world.seed, context.npc, context.tick)));
    if (rng.next() < this.idleBias) {
      return { action: "idle", durationTicks: rng.int(2, 6) };
    }
    return { action: "wander", durationTicks: Number.MAX_SAFE_INTEGER };
  }

  /**
   * Per-NPC, per-decision-point stream derived from world seed + identity +
   * tick. Two worlds with equal seeds behave identically; one NPC's choice
   * never shifts another's RNG stream (decisions are order-independent).
   */
  private seedFor(worldSeed: number, npc: Readonly<NpcEntity>, tick: number): number {
    return ((worldSeed ^ hashString(npc.id) ^ Math.imul(tick + 1, 0x9e3779b1)) >>> 0);
  }
}

function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
