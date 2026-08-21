import {
  EventTypes,
  WORLD_SCHEMA_VERSION,
  advanceOneTick,
  createRngState,
  deriveWorldId,
  vec3,
  type Entity,
  type EntityId,
  type NpcEntity,
  type WorldEvent,
  type WorldSnapshot,
} from "@ai-civ/shared";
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
  decide: () => ({ action: "idle", durationTicks: 8 }),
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

  /** Adopts an existing snapshot (e.g. loaded from disk). Validates schema version. */
  static fromSnapshot(snapshot: WorldSnapshot, options: SimulationEngineOptions = {}): SimulationEngine {
    if (snapshot.schemaVersion !== WORLD_SCHEMA_VERSION) {
      throw new Error(
        `Unsupported world schema version ${snapshot.schemaVersion} (expected ${WORLD_SCHEMA_VERSION}).`,
      );
    }
    return new SimulationEngine(snapshot, options);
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

  /** Spawns an NPC and emits an event. Returns the created entity. */
  spawnNpc(input: { name: string; position?: { x: number; y: number; z: number }; ageYears?: number; tags?: string[] }): NpcEntity {
    this.world.entityCounter += 1;
    const npc: NpcEntity = {
      id: `npc-${this.world.entityCounter}`,
      kind: "npc",
      name: input.name,
      position: input.position ?? vec3(),
      createdAtTick: this.world.time.tick,
      ageYears: input.ageYears ?? 20,
      tags: input.tags ?? [],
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
