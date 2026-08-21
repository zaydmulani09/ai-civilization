import type { EntityId, EventId } from "./ids.js";

/**
 * Events are the world's memory and its observable history.
 * Everything notable that happens produces an event; clients, analytics,
 * and future AI systems consume events rather than peeking into internals.
 */
export interface WorldEvent {
  id: EventId;
  /** Tick on which the event occurred. */
  tick: number;
  type: KnownEventType | (string & {});
  /** Human-readable summary. */
  description: string;
  /** The entity the event is primarily about, if any. */
  subjectId?: EntityId;
  /** Other entities involved. */
  relatedEntityIds?: EntityId[];
  /** Structured payload for programmatic consumers. */
  data?: Record<string, unknown>;
  importance: EventImportance;
}

export type EventImportance = "trivial" | "minor" | "notable" | "major";

/** Well-known event types. Open to extension via the string escape hatch above. */
export const EventTypes = {
  DayBegan: "day-began",
  NightBegan: "night-began",
  NpcSpawned: "npc-spawned",
  EntityCreated: "entity-created",
  NpcArrived: "npc-arrived",
  NpcAte: "npc-ate",
  NpcSocialized: "npc-socialized",
  ResourceDepleted: "resource-depleted",
  WorldCreated: "world-created",
} as const;

export type KnownEventType = (typeof EventTypes)[keyof typeof EventTypes];
