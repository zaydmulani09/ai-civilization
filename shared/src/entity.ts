import type { EntityId, Vec3 } from "./ids.js";

/** All entity kinds that can exist in the world. Foundational set; extend deliberately. */
export type EntityKind = "npc" | "location" | "resource-node" | "item" | "organization";

export interface EntityBase {
  id: EntityId;
  kind: EntityKind;
  name: string;
  position: Vec3;
  /** Tick on which this entity came into existence. */
  createdAtTick: number;
  tags: string[];
}

/**
 * A simulated person. Deliberately minimal in P001: identity + position +
 * an optional current plan produced by the decision layer.
 *
 * Needs, goals, relationships, memory and so on are added by later prompts —
 * the contract here is the stable anchor they will attach to.
 */
export interface NpcPlan {
  action: "wander" | "idle";
  /** Tick until which the plan remains active (inclusive). */
  untilTick: number;
  targetPosition?: Vec3;
}

export interface NpcEntity extends EntityBase {
  kind: "npc";
  ageYears: number;
  plan?: NpcPlan;
}

/** A named place NPCs can be, travel to, or belong to. */
export interface LocationEntity extends EntityBase {
  kind: "location";
  radius: number;
}

/** A harvestable/extractable quantity of a resource in the world. */
export interface ResourceNodeEntity extends EntityBase {
  kind: "resource-node";
  resourceType: string;
  amountRemaining: number;
}

/** A portable object. `heldBy` references an NPC or organization, if carried/owned. */
export interface ItemEntity extends EntityBase {
  kind: "item";
  itemType: string;
  heldBy?: EntityId;
}

/** A group of entities organized around shared purpose (future: jobs, businesses, polities). */
export interface OrganizationEntity extends EntityBase {
  kind: "organization";
  memberIds: EntityId[];
  foundedTick: number;
}

export type Entity =
  | NpcEntity
  | LocationEntity
  | ResourceNodeEntity
  | ItemEntity
  | OrganizationEntity;

export function isNpc(entity: Entity): entity is NpcEntity {
  return entity.kind === "npc";
}
