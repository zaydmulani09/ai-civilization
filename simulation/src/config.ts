import type { NeedKind } from "@ai-civ/shared";

/**
 * Centralized simulation tuning (P002 rule: no magic numbers scattered in
 * systems). Everything a future balance prompt needs lives here.
 *
 * Rates are per tick; one tick defaults to one simulated hour.
 */
export const SIM_CONFIG = {
  moveSpeed: 1,
  /** Distance an NPC can perceive entities during its decision phase. */
  perceptionRadius: 14,
  wanderRadius: 8,
  /** Reconsider plans at least every N ticks, staggered across NPCs. */
  decisionIntervalTicks: 8,

  needRates: {
    hunger: 0.35,
    /** Tiredness accumulates while awake; rest (act phase) relieves it fast. */
    energy: 0.28,
    safety: 0.02,
    social: 0.22,
    comfort: 0.06,
    purpose: 0.05,
  } as Record<NeedKind, number>,

  /** Relative urgency of each need when computing goal priority (0..1+). */
  needWeights: {
    hunger: 1.0,
    safety: 0.95,
    energy: 0.9,
    social: 0.7,
    comfort: 0.5,
    purpose: 0.55,
  } as Record<NeedKind, number>,

  /**
   * Day/night rhythm (P003). Hours are in tick units within a day
   * (default 24 ticks = 24 hours). Periods: night [22..06), morning
   * [06..11), day [11..18), evening [18..22) — matching the prompt's
   * reference clock. Night multiplies the decay of the listed needs.
   */
  dayCycle: {
    dayStartHour: 6,
    morningEndHour: 11,
    eveningStartHour: 18,
    nightStartHour: 22,
    nightRateMultipliers: { energy: 1.6, safety: 2.5, comfort: 1.8 } as Partial<Record<NeedKind, number>>,
  },

  /**
   * Resource regrowth (P003). Rate is amount per tick of growth; growth is
   * applied in batches every `regrowthIntervalTicks` (rate x interval) so
   * slower resources can tick less often. Capped at each node's capacity.
   */
  regrowthPerTick: { food: 0.05 } as Record<string, number>,
  regrowthIntervalTicks: 1,

  /** Resting quality: multiplier on relief when resting at an amenity location. */
  restAmenityBonus: 2.2,

  thresholds: {
    /** At/above this a need is urgent enough to generate a goal. */
    urgent: 60,
    /** At/above this the need is critical (priority boost). */
    critical: 85,
    /** At/below this a satisfy-need goal completes. */
    satisfied: 20,
  },

  rest: { energyReliefPerTick: 3, comfortReliefPerTick: 0.4 },
  eat: { foodPerMeal: 15, hungerReliefPerMeal: 45 },
  socialize: { interactRadius: 2.5, actorRelief: 35, targetRelief: 15 },
  explore: { purposeReliefOnArrival: 30, comfortReliefOnArrival: 4 },

  limits: {
    maxActiveGoalsPerNpc: 6,
    maxGoalsRetainedPerNpc: 24,
    maxMemoriesPerNpc: 32,
    /** Memories with importance >= this survive pruning ("vivid"). */
    vividImportance: 0.75,
    maxKnowledgeFactsPerNpc: 64,
    maxNearbyEntitiesInContext: 10,
    maxRelevantMemoriesInContext: 8,
    maxKnownEntitiesInContext: 16,
    maxRecentWorldEventsInContext: 12,
  },
} as const;

export type SimConfig = typeof SIM_CONFIG;
