import type { Entity } from "./entity.js";
import type { WorldEvent } from "./event.js";
import type { EntityId, WorldId } from "./ids.js";
import { fnv1a, type RngState } from "./rng.js";
import type { SimulationTime } from "./time.js";

/**
 * The complete serializable state of a world at an instant.
 *
 * `WorldSnapshot` is the single source of truth. It contains only plain data
 * (no classes, no methods) so it can be saved, loaded, diffed, replayed and
 * shipped between processes without friction.
 */
export interface WorldSnapshot {
  /**
   * Bump on any breaking change to the shape of this contract.
   * v2: NPC interiority (traits, needs, goals, memories, knowledge) —
   * v1 worlds are migrated on load (see SimulationEngine.fromSnapshot).
   */
  schemaVersion: 2;
  id: WorldId;
  name: string;
  seed: number;
  /** Radius of the (circular) habitable area around the origin. */
  boundsRadius: number;
  time: SimulationTime;
  /** All entities, keyed by id. A plain record for JSON friendliness. */
  entities: Record<EntityId, Entity>;
  /** Bounded recent-event log (the engine keeps the most recent N events). */
  eventLog: WorldEvent[];
  /** Total events ever emitted (eventLog is a bounded window over this). */
  totalEventsEmitted: number;
  /** Monotonic counter used to mint entity ids deterministically. */
  entityCounter: number;
  /** Serialized PRNG state — restoring this preserves determinism across save/load. */
  rngState: RngState;
}

export const WORLD_SCHEMA_VERSION = 2 as const;

export interface CreateWorldOptions {
  name?: string;
  seed?: number;
  /** Ticks per simulated day. Default 24 (one tick = one hour). */
  ticksPerDay?: number;
}

/** Derives a stable world id from name + seed. Deterministic worlds deserve deterministic ids. */
export function deriveWorldId(name: string, seed: number): WorldId {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 24);
  return `world-${slug || "unnamed"}-${fnv1a(`${name}:${seed}`).toString(36)}`;
}
