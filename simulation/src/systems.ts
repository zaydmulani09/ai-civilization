import {
  EventTypes,
  createRng,
  dayOf,
  isDayStart,
  type NpcEntity,
  type RngState,
  type Vec3,
  type WorldEvent,
  type WorldSnapshot,
} from "@ai-civ/shared";
import { appendEvent } from "./events.js";
import type { DecisionProvider } from "./ports.js";

/**
 * Per-tick simulation systems. Systems are pure-ish functions over the world
 * snapshot: they read state, consume the deterministic RNG in a fixed order,
 * mutate the snapshot, and emit events. Nothing here knows about rendering
 * or AI providers — decisions arrive through the `DecisionProvider` port.
 */

/** Units an NPC moves per tick. Deliberately simple for P001. */
const NPC_MOVE_SPEED = 1;

export interface TickContext {
  world: WorldSnapshot;
  rngState: RngState;
  decisionProvider: DecisionProvider;
  maxEventLogSize: number;
}

export function runTick(ctx: TickContext): WorldEvent[] {
  const emitted: WorldEvent[] = [];
  const { world } = ctx;

  // 1. Time boundary events (e.g. a new day begins).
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
  }

  // 2. NPC systems: decide (only when due), then act.
  const rng = createRng(ctx.rngState);
  const npcs = Object.values(world.entities).filter((e): e is NpcEntity => e.kind === "npc");
  npcs.forEach((npc, index) => {
    emitted.push(...decideIfDue(ctx, rng, npc, index));
    emitted.push(...actOnPlan(ctx, npc));
  });

  return emitted;
}

/**
 * Consult the decision provider only when the NPC's plan has expired.
 * This is the seam that keeps future LLM usage cheap and throttled:
 * decisions happen on a cadence, actions happen every tick.
 */
function decideIfDue(
  ctx: TickContext,
  rng: ReturnType<typeof createRng>,
  npc: NpcEntity,
  index: number,
): WorldEvent[] {
  const tick = ctx.world.time.tick;
  const planExpired = !npc.plan || npc.plan.untilTick < tick;
  // Staggered periodic reconsideration keeps provider load spread across ticks.
  const scheduled = (tick + index) % 8 === 0;
  if (!planExpired && !scheduled) return [];

  const decision = ctx.decisionProvider.decide({ world: ctx.world, npc, tick });
  applyDecision(npc, decision, rng, ctx.world.boundsRadius, tick);
  return [];
}

function applyDecision(
  npc: NpcEntity,
  decision: { action: "wander" | "idle"; durationTicks: number },
  rng: ReturnType<typeof createRng>,
  boundsRadius: number,
  tick: number,
): void {
  if (decision.action === "idle") {
    npc.plan = { action: "idle", untilTick: tick + decision.durationTicks };
    return;
  }
  const target = randomPointNear(rng, npc.position, 8, boundsRadius);
  npc.plan = {
    action: "wander",
    untilTick: Number.MAX_SAFE_INTEGER,
    targetPosition: target,
  };
}

function actOnPlan(ctx: TickContext, npc: NpcEntity): WorldEvent[] {
  const plan = npc.plan;
  if (!plan || plan.action !== "wander" || !plan.targetPosition) return [];
  const target = plan.targetPosition;
  const dx = target.x - npc.position.x;
  const dz = target.z - npc.position.z;
  const dist = Math.hypot(dx, dz);

  if (dist <= NPC_MOVE_SPEED) {
    npc.position = { ...target };
    plan.targetPosition = undefined;
    plan.untilTick = Math.max(plan.untilTick, ctx.world.time.tick + 4);
    return [
      appendEvent(
        ctx.world,
        {
          tick: ctx.world.time.tick,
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

  const step = NPC_MOVE_SPEED / dist;
  npc.position = {
    x: npc.position.x + dx * step,
    y: npc.position.y,
    z: npc.position.z + dz * step,
  };
  return [];
}

function randomPointNear(
  rng: ReturnType<typeof createRng>,
  origin: Vec3,
  radius: number,
  boundsRadius: number,
): Vec3 {
  // Single deterministic sample, pulled back inside the bounds if needed.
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
