import type { ResourceNodeEntity, WorldSnapshot } from "@ai-civ/shared";
import type { SimConfig } from "./config.js";

/**
 * Resource system (P003): generic consumption and deterministic regeneration.
 *
 * Resources are environmental entities (`resource-node`). Consumption
 * validates availability and never produces negative quantities.
 * Regeneration is configured per resource type with a rate, a capacity
 * ceiling per node, and a batching interval — finite resources simply have
 * no regrowth entry.
 */

/**
 * Attempts to consume `amount` from a node. Returns the amount actually
 * consumed (0 when the node is empty). Clamps at zero; never negative.
 */
export function consumeResource(node: ResourceNodeEntity, amount: number): number {
  if (amount <= 0) return 0;
  const taken = Math.min(node.amountRemaining, amount);
  node.amountRemaining = Math.max(0, node.amountRemaining - taken);
  return taken;
}

/**
 * Applies one tick of regeneration. Growth for each resource type is applied
 * in batches every `regrowthIntervalTicks` (rate x interval), capped at the
 * node's capacity. Deterministic and stateless: the schedule derives purely
 * from the tick number.
 */
export function regrowResources(world: WorldSnapshot, cfg: SimConfig, tick: number): void {
  const interval = Math.max(1, cfg.regrowthIntervalTicks);
  if (tick % interval !== 0) return;
  for (const entity of Object.values(world.entities)) {
    if (entity.kind !== "resource-node") continue;
    const rate = cfg.regrowthPerTick[entity.resourceType];
    if (!rate) continue; // finite resource types never regenerate
    const cap = entity.capacity ?? entity.amountRemaining;
    if (entity.amountRemaining >= cap) continue;
    entity.amountRemaining = Math.min(cap, entity.amountRemaining + rate * interval);
  }
}

/** Convenience for UI/debug: fill fraction of a node in [0,1]. */
export function fillFraction(node: ResourceNodeEntity): number {
  const cap = Math.max(node.capacity ?? node.amountRemaining, Number.EPSILON);
  return Math.min(1, node.amountRemaining / cap);
}
