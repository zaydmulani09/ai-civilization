import type { EntityId, Vec3 } from "./ids.js";

/**
 * NPC interiority contracts: needs, goals, memories, knowledge, traits.
 *
 * These are pure serializable data. All *behavior* over them lives in the
 * simulation package; shared stays dependency-free so every consumer
 * (simulation, ai, persistence, client) can speak the same shapes.
 */

/** Bounded need scale shared by all needs: 0 = fully satisfied, 100 = desperate. */
export type NeedKind = "hunger" | "energy" | "safety" | "social" | "comfort" | "purpose";

export const NEED_KINDS = [
  "hunger",
  "energy",
  "safety",
  "social",
  "comfort",
  "purpose",
] as const;

export type NpcNeeds = Record<NeedKind, number>;

export function clampNeed(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function initialNeeds(value = 25): NpcNeeds {
  return {
    hunger: value,
    energy: value,
    safety: value,
    social: value,
    comfort: value,
    purpose: value,
  };
}

/**
 * Minimal trait set (P002). Only traits that already influence behavior:
 * `socialDrive` scales social-need growth and social goal priority;
 * `appetite` scales hunger growth. Later prompts extend this — architecture
 * already routes all decay through per-NPC multipliers.
 */
export interface NpcTraits {
  /** 0..∞ multiplier on social need growth (1 = average). */
  socialDrive: number;
  /** 0..∞ multiplier on hunger growth (1 = average). Lower tolerates hunger longer. */
  appetite: number;
}

export const DEFAULT_TRAITS: NpcTraits = { socialDrive: 1, appetite: 1 };

export type GoalStatus = "active" | "completed" | "abandoned";

export type GoalType = "satisfy_need" | "explore";

/** A persistent motivation derived from needs or curiosity. Intentionally simple. */
export interface Goal {
  id: string;
  type: GoalType;
  /** For `satisfy_need` goals: which need this goal serves. */
  target?: NeedKind;
  /** 0..1, recomputed live from current need urgency. */
  priority: number;
  status: GoalStatus;
  createdAtTick: number;
  resolvedAtTick?: number;
  expiresAtTick?: number;
}

/**
 * A remembered episode. No embeddings, no vector store — deterministic,
 * metadata-based retrieval only (recency × importance).
 */
export interface Memory {
  id: string;
  tick: number;
  type: string;
  summary: string;
  /** 0..1. Memories at or above the vivid threshold survive retention pruning. */
  importance: number;
  relatedEntityIds: EntityId[];
  position?: Vec3;
}

/**
 * A structured fact the NPC believes about the world, e.g.
 * subject=<grove-id>, predicate="provides", object="food".
 * Facts may be stale; nothing guarantees truth. That is a feature.
 */
export interface KnowledgeFact {
  id: string;
  learnedAtTick: number;
  subject: EntityId | string;
  predicate: string;
  object: string;
}
