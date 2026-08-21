import {
  distance,
  isDayStart,
  type EntityId,
  type Memory,
  type NeedKind,
  type NpcEntity,
  type WorldSnapshot,
} from "@ai-civ/shared";
import { isNightTick } from "./environment.js";
import type { SimConfig } from "./config.js";
import { rankMemoriesByRelevance } from "./memory-recorder.js";
import type { DecisionContext, KnownEntityInfo, NearbyEntityInfo } from "./ports.js";

/**
 * Perception + context building.
 *
 * `observeEnvironment` is the NPC's senses: it upserts knowledge facts for
 * resource nodes and amenity locations within perception radius. It runs
 * only at decision points (never per tick) and is the one place interiority
 * learns about the world.
 *
 * `buildDecisionContext` is a pure bounded projection: providers never see
 * the whole world, only what this NPC can perceive or already knows.
 */

const FOOD_RESOURCE_TYPES = new Set(["food"]);

/** Learns what is visible. Mutates only npc.knowledge (bounded, deduped). */
export function observeEnvironment(
  npc: NpcEntity,
  world: Readonly<WorldSnapshot>,
  cfg: SimConfig,
): void {
  for (const entity of Object.values(world.entities)) {
    if (distance(npc.position, entity.position) > cfg.perceptionRadius) continue;
    if (entity.kind === "resource-node" && entity.amountRemaining > 0 && FOOD_RESOURCE_TYPES.has(entity.resourceType)) {
      upsertFact(npc, entity.id, "provides", entity.resourceType, world.time.tick, cfg);
    }
    if (entity.kind === "location") {
      for (const amenity of entity.amenities) {
        upsertFact(npc, entity.id, "offers", amenity, world.time.tick, cfg);
      }
    }
  }
}

/** Upserts by (subject,predicate); newest wins; bounded by the knowledge cap. */
function upsertFact(
  npc: NpcEntity,
  subject: EntityId | string,
  predicate: string,
  object: string,
  tick: number,
  cfg: SimConfig,
): void {
  const existing = npc.knowledge.find((k) => k.subject === subject && k.predicate === predicate);
  if (existing) {
    existing.object = object;
    existing.learnedAtTick = tick;
    return;
  }
  if (npc.knowledge.length >= cfg.limits.maxKnowledgeFactsPerNpc) return;
  npc.knowledge.push({ id: `k-${subject}-${predicate}`, learnedAtTick: tick, subject, predicate, object });
}

/**
 * Builds the bounded context handed to a DecisionProvider. Pure read —
 * no mutation of any world state.
 */
export function buildDecisionContext(
  world: Readonly<WorldSnapshot>,
  npc: Readonly<NpcEntity>,
  cfg: SimConfig,
): DecisionContext {
  const nearby: NearbyEntityInfo[] = [];
  for (const entity of Object.values(world.entities)) {
    if (entity.id === npc.id) continue;
    const d = distance(npc.position, entity.position);
    if (d > cfg.perceptionRadius) continue;
    nearby.push({ id: entity.id, kind: entity.kind, name: entity.name, distance: d });
  }
  nearby.sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id));

  // Mental map: resolve known subjects against current world entities.
  // Excludes stale NPC positions but keeps locations/nodes even if their
  // resource is momentarily empty (it may regrow).
  const knownEntities: KnownEntityInfo[] = [];
  for (const fact of npc.knowledge) {
    if (knownEntities.length >= cfg.limits.maxKnownEntitiesInContext) break;
    const entity = world.entities[fact.subject];
    if (!entity || entity.kind === "npc") continue;
    knownEntities.push({
      id: entity.id,
      kind: entity.kind,
      name: entity.name,
      position: entity.position,
      ...(entity.kind === "resource-node"
        ? { resourceType: entity.resourceType, amountRemaining: entity.amountRemaining }
        : {}),
      ...(entity.kind === "location" ? { amenities: [...entity.amenities] } : {}),
    });
  }

  const relevantMemories: Memory[] = rankMemoriesByRelevance(npc.memories, world.time.tick).slice(
    0,
    cfg.limits.maxRelevantMemoriesInContext,
  );

  const recentWorldEvents = world.eventLog
    .slice(-cfg.limits.maxRecentWorldEventsInContext)
    .map((e) => ({ tick: e.tick, type: e.type, description: e.description }));

  const needsByUrgency = (Object.entries(npc.needs) as [NeedKind, number][])
    .map(([kind, value]) => ({ kind, value }))
    .sort((a, b) => b.value - a.value);

  return {
    tick: world.time.tick,
    day: Math.floor((Math.max(world.time.tick, 1) - 1) / world.time.ticksPerDay) + 1,
    ticksPerDay: world.time.ticksPerDay,
    isNight: isNightTick(world.time.tick, world.time.ticksPerDay),
    boundsRadius: world.boundsRadius,
    self: npc,
    activeGoals: npc.goals.filter((g) => g.status === "active"),
    needsByUrgency,
    nearbyEntities: nearby.slice(0, cfg.limits.maxNearbyEntitiesInContext),
    knownEntities,
    relevantMemories,
    recentWorldEvents,
  };
}

/**
 * Nearest entity that can satisfy hunger: prefers the mental map (may lie
 * beyond perception), falls back to anything visible right now.
 */
export function findFoodTarget(ctx: DecisionContext): KnownEntityInfo | NearbyEntityInfo | undefined {
  let bestId: EntityId | undefined;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const known of ctx.knownEntities) {
    if (!isFoodNode(known)) continue;
    const d = Math.hypot(known.position.x - ctx.self.position.x, known.position.z - ctx.self.position.z);
    if (d < bestDist) {
      bestDist = d;
      bestId = known.id;
    }
  }
  for (const near of ctx.nearbyEntities) {
    if (near.kind !== "resource-node" || !isKnownFood(near.id)) continue;
    if (near.distance < bestDist) {
      bestDist = near.distance;
      bestId = near.id;
    }
  }
  if (!bestId) return undefined;
  return ctx.knownEntities.find((k) => k.id === bestId) ?? ctx.nearbyEntities.find((n) => n.id === bestId);

  function isKnownFood(id: EntityId): boolean {
    const known = ctx.knownEntities.find((k) => k.id === id);
    return known !== undefined ? isFoodNode(known) : false;
  }
}

function isFoodNode(info: KnownEntityInfo): boolean {
  return info.kind === "resource-node" && info.resourceType !== undefined && FOOD_RESOURCE_TYPES.has(info.resourceType);
}

/**
 * Nearest known location offering a "rest" amenity, or undefined if the NPC
 * knows of none (it will rest wherever it stands).
 */
export function findRestTarget(ctx: DecisionContext): KnownEntityInfo | undefined {
  let best: KnownEntityInfo | undefined;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const known of ctx.knownEntities) {
    if (known.kind !== "location") continue;
    if (!known.amenities?.includes("rest")) continue;
    const d = Math.hypot(known.position.x - ctx.self.position.x, known.position.z - ctx.self.position.z);
    if (d < bestDist) {
      bestDist = d;
      best = known;
    }
  }
  return best;
}
