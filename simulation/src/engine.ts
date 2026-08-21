import {
  DEFAULT_TRAITS,
  EventTypes,
  WORLD_SCHEMA_VERSION,
  advanceOneTick,
  clampNeed,
  createRng,
  createRngState,
  deriveWorldId,
  initialNeeds,
  vec3,
  type Entity,
  type EntityId,
  type LocationEntity,
  type NpcEntity,
  type ResourceNodeEntity,
  type WorldEvent,
  type WorldSnapshot,
} from "@ai-civ/shared";
import { SIM_CONFIG } from "./config.js";
import { appendEvent, getRecentEvents } from "./events.js";
import type { DecisionProvider, WorldRepository } from "./ports.js";
import { runTick } from "./systems.js";

export interface SimulationEngineOptions {
  name?: string;
  seed?: number;
  ticksPerDay?: number;
  /** AI decision layer. Defaults to a built-in always-idle provider so the world runs with no AI configured. */
  decisionProvider?: DecisionProvider;
  maxEventLogSize?: number;
}

export interface AdvanceResult {
  ticksAdvanced: number;
  newEvents: WorldEvent[];
}

/**
 * The built-in fallback provider. Its existence enforces the project rule
 * that civilization must keep running when no AI (or a failed AI) is present.
 */
const idleProvider: DecisionProvider = {
  id: "builtin-idle",
  decide: () => ({ action: "idle", purpose: "none", durationTicks: 8, reason: "no provider configured" }),
};

const DEFAULT_MAX_EVENT_LOG = 200;

/**
 * Owns a `WorldSnapshot` and advances it through discrete ticks.
 *
 * The engine is the only writer of world state. It knows nothing about
 * rendering, storage or any specific AI vendor — those arrive as ports.
 */
export class SimulationEngine {
  private readonly decisionProvider: DecisionProvider;
  private readonly maxEventLogSize: number;

  private constructor(
    private readonly world: WorldSnapshot,
    options: SimulationEngineOptions,
  ) {
    this.decisionProvider = options.decisionProvider ?? idleProvider;
    this.maxEventLogSize = options.maxEventLogSize ?? DEFAULT_MAX_EVENT_LOG;
  }

  /** Creates a brand-new world at tick 0. */
  static createWorld(options: SimulationEngineOptions = {}): SimulationEngine {
    const name = options.name ?? "New Civilization";
    const seed = options.seed ?? 1;
    const ticksPerDay = options.ticksPerDay ?? 24;

    const world: WorldSnapshot = {
      schemaVersion: WORLD_SCHEMA_VERSION,
      id: deriveWorldId(name, seed),
      name,
      seed,
      boundsRadius: 48,
      time: { tick: 0, ticksPerDay },
      entities: {},
      eventLog: [],
      totalEventsEmitted: 0,
      entityCounter: 0,
      rngState: createRngState(seed),
    };

    const engine = new SimulationEngine(world, options);
    appendEvent(
      world,
      {
        tick: 0,
        type: EventTypes.WorldCreated,
        description: `The world "${name}" came into existence.`,
        importance: "major",
        data: { seed },
      },
      engine.maxEventLogSize,
    );
    return engine;
  }

  /**
   * Adopts an existing snapshot (e.g. loaded from disk).
   * Migrates older schema versions forward (v1 -> v2 adds NPC interiority
   * defaults); rejects snapshots from newer, unknown versions.
   */
  static fromSnapshot(snapshot: WorldSnapshot, options: SimulationEngineOptions = {}): SimulationEngine {
    const migrated = migrateSnapshot(structuredClone(snapshot));
    if ((migrated.schemaVersion as number) !== WORLD_SCHEMA_VERSION) {
      throw new Error(
        `Unsupported world schema version ${migrated.schemaVersion} (expected ${WORLD_SCHEMA_VERSION}).`,
      );
    }
    return new SimulationEngine(migrated, options);
  }

  get id(): string {
    return this.world.id;
  }

  get name(): string {
    return this.world.name;
  }

  /**
   * Live read-only view of world state. Treat as immutable — mutating it
   * corrupts the simulation. Use {@link exportSnapshot} when you need to own
   * a copy (e.g. for persistence).
   */
  getWorldState(): Readonly<WorldSnapshot> {
    return this.world;
  }

  /** Deep, owned copy of the current state. */
  exportSnapshot(): WorldSnapshot {
    return structuredClone(this.world);
  }

  getEntity(id: EntityId): Entity | undefined {
    return this.world.entities[id];
  }

  getRecentEvents(count: number): WorldEvent[] {
    return getRecentEvents(this.world, count);
  }

  /**
   * Spawns an NPC with seeded interiority and emits an event.
   *
   * Initial needs and traits are drawn from the world's deterministic RNG
   * stream, so identical seeds produce identical populations.
   */
  spawnNpc(input: { name: string; position?: { x: number; y: number; z: number }; ageYears?: number; tags?: string[] }): NpcEntity {
    this.world.entityCounter += 1;
    const rng = createRng(this.world.rngState);
    const needs = initialNeeds();
    for (const key of Object.keys(needs) as (keyof typeof needs)[]) {
      needs[key] = 15 + Math.floor(rng.next() * 30); // 15..44: nobody starts desperate
    }
    const traits = {
      socialDrive: 0.5 + rng.next(), // 0.5..1.5
      appetite: 0.7 + rng.next() * 0.6, // 0.7..1.3
    };

    const npc: NpcEntity = {
      id: `npc-${this.world.entityCounter}`,
      kind: "npc",
      name: input.name,
      position: input.position ?? vec3(),
      createdAtTick: this.world.time.tick,
      ageYears: input.ageYears ?? 20,
      tags: input.tags ?? [],
      traits,
      needs,
      goals: [],
      memories: [],
      knowledge: [],
      goalCounter: 0,
      memoryCounter: 0,
    };
    this.world.entities[npc.id] = npc;
    appendEvent(
      this.world,
      {
        tick: this.world.time.tick,
        type: EventTypes.NpcSpawned,
        description: `${npc.name} entered the world.`,
        subjectId: npc.id,
        importance: "notable",
        data: { ageYears: npc.ageYears },
      },
      this.maxEventLogSize,
    );
    return npc;
  }

  /** Spawns a harvestable resource node (e.g. a berry grove) and emits an event. */
  spawnResourceNode(input: {
    name: string;
    position: { x: number; y: number; z: number };
    resourceType?: string;
    amountRemaining?: number;
    tags?: string[];
  }): ResourceNodeEntity {
    this.world.entityCounter += 1;
    const node: ResourceNodeEntity = {
      id: `node-${this.world.entityCounter}`,
      kind: "resource-node",
      name: input.name,
      position: input.position,
      createdAtTick: this.world.time.tick,
      tags: input.tags ?? [],
      resourceType: input.resourceType ?? "food",
      amountRemaining: input.amountRemaining ?? 120,
      capacity: input.amountRemaining ?? 120,
    };
    this.world.entities[node.id] = node;
    appendEvent(
      this.world,
      {
        tick: this.world.time.tick,
        type: EventTypes.EntityCreated,
        description: `${node.name} (${node.resourceType}) now exists at ${Math.round(node.position.x)},${Math.round(node.position.z)}.`,
        subjectId: node.id,
        importance: "notable",
      },
      this.maxEventLogSize,
    );
    return node;
  }

  /** Spawns a named location. Amenities (e.g. "rest") unlock behaviors keyed off them. */
  spawnLocation(input: {
    name: string;
    position: { x: number; y: number; z: number };
    radius?: number;
    amenities?: string[];
    tags?: string[];
  }): LocationEntity {
    this.world.entityCounter += 1;
    const location: LocationEntity = {
      id: `loc-${this.world.entityCounter}`,
      kind: "location",
      name: input.name,
      position: input.position,
      createdAtTick: this.world.time.tick,
      tags: input.tags ?? [],
      radius: input.radius ?? 4,
      amenities: input.amenities ?? [],
    };
    this.world.entities[location.id] = location;
    appendEvent(
      this.world,
      {
        tick: this.world.time.tick,
        type: EventTypes.EntityCreated,
        description: `${location.name} was founded at ${Math.round(location.position.x)},${Math.round(location.position.z)}.`,
        subjectId: location.id,
        importance: "notable",
      },
      this.maxEventLogSize,
    );
    return location;
  }

  /** Advances the simulation by `ticks` discrete steps. */
  advance(ticks = 1): AdvanceResult {
    if (!Number.isInteger(ticks) || ticks < 1) {
      throw new Error(`advance() requires a positive integer, received ${ticks}`);
    }
    const newEvents: WorldEvent[] = [];
    for (let i = 0; i < ticks; i++) {
      this.world.time = advanceOneTick(this.world.time);
      newEvents.push(
        ...runTick({
          world: this.world,
          rngState: this.world.rngState,
          decisionProvider: this.decisionProvider,
          maxEventLogSize: this.maxEventLogSize,
          config: SIM_CONFIG,
        }),
      );
    }
    return { ticksAdvanced: ticks, newEvents };
  }

  /** Persists the current snapshot through the repository port. */
  async saveTo(repository: WorldRepository): Promise<void> {
    await repository.save(this.exportSnapshot());
  }

  /** Loads a world by id through the repository port. Returns null if absent. */
  static async loadFrom(
    repository: WorldRepository,
    id: string,
    options: SimulationEngineOptions = {},
  ): Promise<SimulationEngine | null> {
    const snapshot = await repository.load(id);
    return snapshot ? SimulationEngine.fromSnapshot(snapshot, options) : null;
  }
}

/**
 * Schema migrations. Saves are sacred (constitution §3): old worlds must
 * load into new code. Each step upgrades one version, in place, explicitly.
 */
type AnyVersionSnapshot = Omit<WorldSnapshot, "schemaVersion"> & { schemaVersion: number };

function migrateSnapshot(snapshot: WorldSnapshot): WorldSnapshot {
  const s = snapshot as AnyVersionSnapshot;
  // v1 -> v2: NPCs gained interiority. Give every NPC calm defaults.
  if (s.schemaVersion === 1) {
    for (const entity of Object.values(snapshot.entities)) {
      if (entity.kind !== "npc") continue;
      const npc = entity as NpcEntity;
      npc.traits = { ...DEFAULT_TRAITS };
      npc.needs = initialNeeds();
      npc.goals = [];
      npc.memories = [];
      npc.knowledge = [];
      npc.goalCounter = 0;
      npc.memoryCounter = 0;
      npc.plan = undefined;
    }
    s.schemaVersion = WORLD_SCHEMA_VERSION;
  }
  return snapshot;
}
