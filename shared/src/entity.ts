import type { EntityId, Vec3 } from "./ids.js";
import type {
  Goal,
  KnowledgeFact,
  Memory,
  NpcNeeds,
  NpcTraits,
} from "./needs.js";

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
 * What an NPC is currently doing. Plans are short-lived: decisions write
 * them, the act phase executes them tick by tick, consequences resolve on
 * arrival or expiry.
 *
 * `travel_to_entity` plans carry a purpose ("eat", "socialize") so the act
 * phase knows which consequence to resolve when the target is reached.
 */
export type PlanAction = "idle" | "wander" | "travel_to_entity";
export type PlanPurpose = "rest" | "eat" | "socialize" | "explore" | "none";

export interface NpcPlan {
  action: PlanAction;
  /** Tick until which the plan remains active (inclusive). */
  untilTick: number;
  purpose: PlanPurpose;
  targetPosition?: Vec3;
  targetEntityId?: EntityId;
  /** Goal this plan is pursuing, if any — completed when the goal completes. */
  goalId?: string;
}

/**
 * A simulated person with interiority (P002).
 *
 * Interiority is plain serializable state carried on the entity so it
 * survives save/load automatically and determinism tests can compare it
 * byte-for-byte. All interpretation of this state lives in simulation
 * systems; providers only ever see a bounded read-only context.
 */
export interface NpcEntity extends EntityBase {
  kind: "npc";
  ageYears: number;
  traits: NpcTraits;
  needs: NpcNeeds;
  goals: Goal[];
  memories: Memory[];
  knowledge: KnowledgeFact[];
  /** Per-NPC monotonic counters for deterministic id minting. */
  goalCounter: number;
  memoryCounter: number;
  plan?: NpcPlan;
}

/**
 * A named place NPCs can be, travel to, or belong to.
 * `amenities` declare what the location offers ("rest", later "market",
 * "shelter"...); systems and providers key off these strings.
 */
export interface LocationEntity extends EntityBase {
  kind: "location";
  radius: number;
  amenities: string[];
}

/** A harvestable/extractable quantity of a resource in the world. */
export interface ResourceNodeEntity extends EntityBase {
  kind: "resource-node";
  resourceType: string;
  amountRemaining: number;
  /** Regrowth ceiling. Optional for pre-P003 saves; treated as current amount when absent. */
  capacity?: number;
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
