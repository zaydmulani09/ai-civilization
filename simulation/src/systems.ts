import {
  EventTypes,
  clampNeed,
  createRng,
  dayOf,
  distance,
  isDayStart,
  type LocationEntity,
  type NpcEntity,
  type RngState,
  type Vec3,
  type WorldEvent,
  type WorldSnapshot,
} from "@ai-civ/shared";
import { isNightTick } from "./environment.js";
import { consumeResource, regrowResources } from "./resources.js";
import type { SimConfig } from "./config.js";
import { buildDecisionContext, observeEnvironment } from "./context.js";
import { appendEvent } from "./events.js";
import {
  abandonGoal,
  completeGoal,
  updateGoals,
} from "./goal-system.js";
import { applyRetention, recordMemory, type RetentionConfig } from "./memory-recorder.js";
import type { DecisionProvider, NpcDecision } from "./ports.js";

/**
 * Per-tick simulation systems.
 *
 * Tick order per NPC (insertion order — determinism depends on it):
 *   1. decayNeeds   — interiority moves with time (traits scale rates)
 *   2. actOnPlan    — execute current plan; resolve arrival consequences
 *                     (eat / socialize / explore relief / rest regeneration)
 *   3. decideIfDue  — when the plan expires or a staggered slot arrives:
 *                     maintain goals -> observe -> build bounded context ->
 *                     consult DecisionProvider -> commit new plan
 *
 * Internal state changes stay internal; only meaningful episodes become
 * world events (ate, socialized, arrived at day boundaries...).
 */

export interface TickContext {
  world: WorldSnapshot;
  rngState: RngState;
  decisionProvider: DecisionProvider;
  maxEventLogSize: number;
  config: SimConfig;
}

export function runTick(ctx: TickContext): WorldEvent[] {
  const emitted: WorldEvent[] = [];
  const { world } = ctx;

  if (isDayStart(world.time.tick, world.time.ticksPerDay)) {
    emitted.push(
      appendEvent(
        world,
        {
          tick: world.time.tick,
          type: EventTypes.DayBegan,
          description: `Day ${dayOf(world.time.tick, world.time.ticksPerDay)} begins.`,
          importance: "minor",
          data: { day: dayOf(world.time.tick, world.time.ticksPerDay) },
        },
        ctx.maxEventLogSize,
      ),
    );
  } else if (
    isNightTick(world.time.tick, world.time.ticksPerDay) &&
    !isNightTick(world.time.tick - 1, world.time.ticksPerDay)
  ) {
    // Nightfall transition — a meaningful daily rhythm marker, emitted once.
    emitted.push(
      appendEvent(
        world,
        {
          tick: world.time.tick,
          type: EventTypes.NightBegan,
          description: "Night falls.",
          importance: "minor",
        },
        ctx.maxEventLogSize,
      ),
    );
  }

  regrowResources(world, ctx.config, world.time.tick);

  const rng = createRng(ctx.rngState);
  const npcs = Object.values(world.entities).filter((e): e is NpcEntity => e.kind === "npc");
  npcs.forEach((npc, index) => {
    decayNeeds(npc, ctx.config, isNightTick(world.time.tick, world.time.ticksPerDay));
    emitted.push(...actOnPlan(ctx, npc));
    decideIfDue(ctx, npc, index, rng);
  });

  return emitted;
}

/** Need decay: rates come from config, scaled by traits and the day/night cycle. */
export function decayNeeds(npc: NpcEntity, cfg: SimConfig, night: boolean): void {
  const n = npc.needs;
  const scaled = (kind: keyof typeof cfg.needRates): number => {
    const base = cfg.needRates[kind];
    if (!night) return base;
    return base * (cfg.dayCycle.nightRateMultipliers[kind] ?? 1);
  };
  n.hunger = clampNeed(n.hunger + scaled("hunger") * npc.traits.appetite);
  n.energy = clampNeed(n.energy + scaled("energy"));
  n.safety = clampNeed(n.safety + scaled("safety"));
  n.social = clampNeed(n.social + scaled("social") * npc.traits.socialDrive);
  n.comfort = clampNeed(n.comfort + scaled("comfort"));
  n.purpose = clampNeed(n.purpose + scaled("purpose"));
}

/**
 * Consult the decision provider only when due: plan expired, or the NPC's
 * staggered reconsideration slot arrived. This is the seam that keeps
 * future LLM usage cheap and throttled.
 */
function decideIfDue(ctx: TickContext, npc: NpcEntity, index: number, rng: ReturnType<typeof createRng>): void {
  const tick = ctx.world.time.tick;
  const planExpired = !npc.plan || npc.plan.untilTick < tick;
  const scheduled = (tick + index) % ctx.config.decisionIntervalTicks === 0;
  if (!planExpired && !scheduled) return;

  updateGoals(
    npc,
    tick,
    {
      thresholds: ctx.config.thresholds,
      needWeights: ctx.config.needWeights,
      maxActiveGoals: ctx.config.limits.maxActiveGoalsPerNpc,
      maxGoalsRetained: ctx.config.limits.maxGoalsRetainedPerNpc,
    },
  );

  // Retention runs at decision points only — bounded work, bounded storage.
  applyRetention(npc.memories, retentionOf(ctx.config));

  // A completed goal invalidates the plan pursuing it.
  if (npc.plan?.goalId && !isGoalStillActive(npc, npc.plan.goalId)) {
    npc.plan = undefined;
  }

  observeEnvironment(npc, ctx.world, ctx.config);
  const context = buildDecisionContext(ctx.world, npc, ctx.config);

  // If the active plan's target vanished or emptied, drop it and rethink now.
  if (npc.plan?.action === "travel_to_entity" && npc.plan.targetEntityId) {
    const target = ctx.world.entities[npc.plan.targetEntityId];
    const gone = !target || target.position === undefined ||
      (target.kind === "resource-node" && target.amountRemaining <= 0);
    if (gone) {
      abandonGoal(npc, npc.plan.goalId, tick);
      npc.plan = undefined;
    }
  }

  const decision = ctx.decisionProvider.decide(context);
  applyDecision(npc, decision, rng, ctx.config, tick, ctx.world.boundsRadius);
}

function isGoalStillActive(npc: NpcEntity, goalId: string): boolean {
  return npc.goals.some((g) => g.id === goalId && g.status === "active");
}

function retentionOf(cfg: SimConfig): RetentionConfig {
  return { maxMemories: cfg.limits.maxMemoriesPerNpc, vividImportance: cfg.limits.vividImportance };
}

/**
 * Multiplier on rest relief when the position sits inside a location that
 * offers a "rest" amenity. 1.0 in the wild.
 */
function restAmenityBonusAt(ctx: TickContext, position: Vec3): number {
  for (const entity of Object.values(ctx.world.entities)) {
    if (entity.kind !== "location") continue;
    const loc = entity as LocationEntity;
    if (!loc.amenities.includes("rest")) continue;
    if (distance(position, loc.position) <= loc.radius) return ctx.config.restAmenityBonus;
  }
  return 1;
}

function applyDecision(
  npc: NpcEntity,
  decision: NpcDecision,
  rng: ReturnType<typeof createRng>,
  cfg: SimConfig,
  tick: number,
  boundsRadius: number,
): void {
  switch (decision.action) {
    case "idle":
      npc.plan = {
        action: "idle",
        purpose: decision.purpose,
        untilTick: tick + Math.max(1, decision.durationTicks),
        goalId: decision.goalId,
      };
      return;
    case "wander":
      npc.plan = {
        action: "wander",
        purpose: decision.purpose,
        untilTick: Number.MAX_SAFE_INTEGER,
        targetPosition: randomPointNear(rng, npc.position, cfg.wanderRadius, boundsRadius),
        goalId: decision.goalId,
      };
      return;
    case "travel_to_entity": {
      if (!decision.targetEntityId) return; // malformed decision; keep previous plan
      npc.plan = {
        action: "travel_to_entity",
        purpose: decision.purpose,
        untilTick: Number.MAX_SAFE_INTEGER,
        targetEntityId: decision.targetEntityId,
        goalId: decision.goalId,
      };
      return;
    }
  }
}

/**
 * Execute one tick of the current plan. Movement is uniform-speed toward the
 * target; consequences resolve on arrival. Rest regenerates every rest tick.
 */
function actOnPlan(ctx: TickContext, npc: NpcEntity): WorldEvent[] {
  const plan = npc.plan;
  if (!plan) return [];
  const tick = ctx.world.time.tick;
  const cfg = ctx.config;

  // Resting: continuous effect while the idle plan is in force. Resting at
  // a location with a "rest" amenity (campfire, shelter) is far better.
  if (plan.action === "idle" && plan.purpose === "rest") {
    const bonus = restAmenityBonusAt(ctx, npc.position);
    npc.needs.energy = clampNeed(npc.needs.energy - cfg.rest.energyReliefPerTick * bonus);
    npc.needs.comfort = clampNeed(npc.needs.comfort - cfg.rest.comfortReliefPerTick * bonus);
    if (npc.needs.energy <= cfg.thresholds.satisfied) {
      completeGoal(npc, plan.goalId, tick);
      if (bonus > 1) {
        recordMemory(npc, {
          tick,
          type: "rested",
          summary: `${npc.name} slept well at a safe place.`,
          importance: 0.35,
          relatedEntityIds: [],
          position: npc.position,
        }, retentionOf(cfg));
      }
      plan.untilTick = tick - 1; // done resting; reconsider next decision point
    }
    return [];
  }

  // Arrived at a rest destination: settle in and keep resting there.
  if (plan.action === "travel_to_entity" && plan.purpose === "rest") {
    const target = ctx.world.entities[plan.targetEntityId ?? ""];
    if (target && target.kind === "location") {
      const remainingTicks = Math.max(
        4,
        Math.ceil((npc.needs.energy - cfg.thresholds.satisfied) / (cfg.rest.energyReliefPerTick * restAmenityBonusAt(ctx, npc.position))),
      );
      npc.plan = { action: "idle", purpose: "rest", untilTick: tick + remainingTicks, goalId: plan.goalId };
      return [];
    }
    // Destination vanished or was never a location; fall through to arrival handling.
    npc.plan = { action: "idle", purpose: "rest", untilTick: tick + 4, goalId: plan.goalId };
    return [];
  }

  let destination: Vec3 | undefined;
  if (plan.action === "wander") destination = plan.targetPosition;
  if (plan.action === "travel_to_entity" && plan.targetEntityId) {
    const entity = ctx.world.entities[plan.targetEntityId];
    if (entity) destination = entity.position;
  }
  if (!destination) return [];

  const dx = destination.x - npc.position.x;
  const dz = destination.z - npc.position.z;
  const dist = Math.hypot(dx, dz);

  if (dist > cfg.moveSpeed) {
    const step = cfg.moveSpeed / dist;
    npc.position = { x: npc.position.x + dx * step, y: npc.position.y, z: npc.position.z + dz * step };
    return [];
  }

  // Arrived.
  npc.position = { ...destination };
  if (plan.action === "wander") plan.targetPosition = undefined;
  plan.untilTick = Math.max(plan.untilTick, tick); // plan spent; decision due soon

  if (plan.action === "travel_to_entity" && plan.targetEntityId) {
    return resolveArrival(ctx, npc, plan.targetEntityId, plan);
  }

  // Wander/explore arrival. Only genuinely exploratory wandering pays down
  // purpose/comfort and completes its goal — arriving somewhere must never
  // "satisfy" a need goal whose pursuit merely began with a search.
  if (plan.action === "wander") {
    const linkedGoal = plan.goalId ? npc.goals.find((g) => g.id === plan.goalId) : undefined;
    const exploratory = plan.purpose === "explore" || linkedGoal?.type === "explore";
    if (exploratory) {
      npc.needs.purpose = clampNeed(npc.needs.purpose - cfg.explore.purposeReliefOnArrival);
      npc.needs.comfort = clampNeed(npc.needs.comfort - cfg.explore.comfortReliefOnArrival);
      completeGoal(npc, plan.goalId, tick);
      recordMemory(npc, {
        tick,
        type: "explored",
        summary: `${npc.name} explored somewhere new.`,
        importance: 0.3,
        relatedEntityIds: [],
        position: npc.position,
      }, retentionOf(cfg));
    }
    return [
      appendEvent(
        ctx.world,
        {
          tick,
          type: EventTypes.NpcArrived,
          description: `${npc.name} arrived somewhere new.`,
          subjectId: npc.id,
          importance: "trivial",
          data: { position: npc.position },
        },
        ctx.maxEventLogSize,
      ),
    ];
  }
  return [];
}

/** Consequences of reaching a travel destination. */
function resolveArrival(
  ctx: TickContext,
  npc: NpcEntity,
  targetId: string,
  plan: NonNullable<NpcEntity["plan"]>,
): WorldEvent[] {
  const tick = ctx.world.time.tick;
  const cfg = ctx.config;
  const target = ctx.world.entities[targetId];
  if (!target) return [];

  // Eat at a food resource node.
  if (target.kind === "resource-node" && plan.purpose === "eat") {
    if (target.amountRemaining <= 0) return []; // someone got there first; re-decide soon
    const wasDepleted = target.amountRemaining <= cfg.eat.foodPerMeal;
    consumeResource(target, cfg.eat.foodPerMeal);
    npc.needs.hunger = clampNeed(npc.needs.hunger - cfg.eat.hungerReliefPerMeal);
    completeGoal(npc, plan.goalId, tick);
    recordMemory(npc, {
      tick,
      type: "ate",
      summary: `${npc.name} ate at ${target.name}.`,
      importance: 0.55,
      relatedEntityIds: [target.id],
      position: npc.position,
    }, retentionOf(cfg));
    const events: WorldEvent[] = [
      appendEvent(
        ctx.world,
        {
          tick,
          type: EventTypes.NpcAte,
          description: `${npc.name} ate at ${target.name}.`,
          subjectId: npc.id,
          relatedEntityIds: [target.id],
          importance: "minor",
          data: { remaining: Math.round(target.amountRemaining * 10) / 10 },
        },
        ctx.maxEventLogSize,
      ),
    ];
    if (wasDepleted) {
      events.push(
        appendEvent(
          ctx.world,
          {
            tick,
            type: EventTypes.ResourceDepleted,
            description: `${target.name} has been stripped bare.`,
            subjectId: target.id,
            importance: "notable",
          },
          ctx.maxEventLogSize,
        ),
      );
    }
    return events;
  }

  // Socialize with another NPC who is actually there.
  if (target.kind === "npc" && plan.purpose === "socialize") {
    if (distance(npc.position, target.position) > cfg.socialize.interactRadius + cfg.moveSpeed) {
      return [];
    }
    npc.needs.social = clampNeed(npc.needs.social - cfg.socialize.actorRelief);
    const other = target as NpcEntity;
    other.needs.social = clampNeed(other.needs.social - cfg.socialize.targetRelief);
    completeGoal(npc, plan.goalId, tick);
    recordMemory(npc, {
      tick,
      type: "socialized",
      summary: `${npc.name} spent time with ${other.name}.`,
      importance: 0.5,
      relatedEntityIds: [other.id],
      position: npc.position,
    }, retentionOf(cfg));
    recordMemory(other, {
      tick,
      type: "socialized",
      summary: `${other.name} spent time with ${npc.name}.`,
      importance: 0.45,
      relatedEntityIds: [npc.id],
      position: other.position,
    }, retentionOf(cfg));
    return [
      appendEvent(
        ctx.world,
        {
          tick,
          type: EventTypes.NpcSocialized,
          description: `${npc.name} and ${other.name} spent time together.`,
          subjectId: npc.id,
          relatedEntityIds: [other.id],
          importance: "minor",
        },
        ctx.maxEventLogSize,
      ),
    ];
  }
  return [];
}

function randomPointNear(
  rng: ReturnType<typeof createRng>,
  origin: Vec3,
  radius: number,
  boundsRadius: number,
): Vec3 {
  const angle = rng.next() * Math.PI * 2;
  const r = rng.next() * radius;
  let x = origin.x + Math.cos(angle) * r;
  let z = origin.z + Math.sin(angle) * r;
  const len = Math.hypot(x, z);
  if (len > boundsRadius) {
    const scale = boundsRadius / len;
    x *= scale;
    z *= scale;
  }
  return { x, y: origin.y, z };
}
