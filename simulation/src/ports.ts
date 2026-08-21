import type {
  EntityId,
  EntityKind,
  Goal,
  Memory,
  NeedKind,
  NpcEntity,
  PlanPurpose,
  WorldId,
  WorldSnapshot,
} from "@ai-civ/shared";
import type { KnowledgeFact } from "@ai-civ/shared";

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
 * frame, and never blocking the tick loop.
 *
 * Since P002 the context is a **bounded projection** of the world (see
 * `buildDecisionContext`): providers never see the full snapshot. This keeps
 * future LLM prompt sizes bounded and per-tick cost predictable.
 */
export type NpcAction = "idle" | "wander" | "travel_to_entity";

export interface NpcDecision {
  action: NpcAction;
  purpose: PlanPurpose;
  /** Ticks this decision should remain in force before reconsidering. */
  durationTicks: number;
  /** Required for `travel_to_entity`. */
  targetEntityId?: EntityId;
  /** The goal this decision serves, if any (completed on success). */
  goalId?: string;
  /** Free-text rationale for observability and debugging. */
  reason: string;
}

/** An entity within perception range, nearest-first ordered by the builder. */
export interface NearbyEntityInfo {
  id: EntityId;
  kind: EntityKind;
  name: string;
  distance: number;
}

/**
 * What an NPC knows about entities it has previously observed. This is the
 * NPC's mental map — it may be stale (the entity may have moved or emptied).
 */
export interface KnownEntityInfo {
  id: EntityId;
  kind: EntityKind;
  name: string;
  position: { x: number; y: number; z: number };
  resourceType?: string;
  amountRemaining?: number;
  /** For locations: amenities the NPC believes it offers ("rest", ...). */
  amenities?: string[];
}

/**
 * Everything an NPC may consider at a decision point. Bounded in every
 * dimension; building this is the only place that scans nearby world state.
 */
export interface DecisionContext {
  tick: number;
  day: number;
  ticksPerDay: number;
  /** True when this tick falls in the night window (see SIM_CONFIG.dayCycle). */
  isNight: boolean;
  boundsRadius: number;
  /** The deciding NPC including full interiority (needs/goals/memories/knowledge). */
  self: Readonly<NpcEntity>;
  activeGoals: readonly Goal[];
  /** Needs sorted most-urgent first. */
  needsByUrgency: readonly { kind: NeedKind; value: number }[];
  nearbyEntities: readonly NearbyEntityInfo[];
  knownEntities: readonly KnownEntityInfo[];
  relevantMemories: readonly Memory[];
  recentWorldEvents: readonly { tick: number; type: string; description: string }[];
}

export interface DecisionProvider {
  /** Stable identifier for observability ("heuristic-v2", "llm-local", ...). */
  readonly id: string;
  decide(context: DecisionContext): NpcDecision;
}
