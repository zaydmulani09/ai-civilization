import type { NpcEntity } from "@ai-civ/shared";
import type { WorldSnapshot, WorldId } from "@ai-civ/shared";

/**
 * Ports (interfaces) the simulation core depends on.
 *
 * The engine defines what it needs; other packages provide implementations:
 *   - `WorldRepository` is implemented by @ai-civ/persistence (JSON files today,
 *     databases later).
 *   - `DecisionProvider` is implemented by @ai-civ/ai (heuristics today,
 *     LLM-backed reasoning later).
 *
 * Dependency direction is always: provider -> simulation, never simulation -> provider.
 */

/** Persistence port: save and restore whole world snapshots. */
export interface WorldRepository {
  save(snapshot: WorldSnapshot): Promise<void>;
  load(id: WorldId): Promise<WorldSnapshot | null>;
}

/**
 * AI decision port. Asked only when an NPC needs to (re)plan — never per
 * frame, and never blocking the tick loop: a slow or unavailable provider
 * must degrade gracefully, not stall civilization.
 */
export type NpcAction = "wander" | "idle";

export interface NpcDecision {
  action: NpcAction;
  /** Ticks this decision should remain in force before reconsidering. */
  durationTicks: number;
}

export interface NpcDecisionContext {
  world: Readonly<WorldSnapshot>;
  npc: Readonly<NpcEntity>;
  tick: number;
}

export interface DecisionProvider {
  /** Stable identifier for observability ("heuristic-v1", "llm-openai", ...). */
  readonly id: string;
  decide(context: NpcDecisionContext): NpcDecision;
}
