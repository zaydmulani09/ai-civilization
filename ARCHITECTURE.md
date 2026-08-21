# Architecture

> Status: **P001 — bootstrap.** This document describes the architecture as it
> stands *and* the seams designed for what comes next. Sections marked
> *(future)* are designed-for but not yet built.

---

## System Overview

```mermaid
flowchart TB
    subgraph Client["3D CLIENT (browser)"]
        R[Rendering - Three.js]
        C[Camera / Input]
        U[UI / HUD]
    end

    subgraph Sim["SIMULATION CORE (@ai-civ/simulation)"]
        E[SimulationEngine]
        S[Tick Systems]
    end

    W[(World State<br/>WorldSnapshot)]
    P[WorldRepository port]
    F[JsonFileWorldRepository]
    D[DecisionProvider port]
    H[Deterministic heuristic]
    L[(LLM providers - future)]

    R -->|reads state via Simulation API| E
    C --> U
    U -->|reads events| E
    E --> S --> W
    E -->|save/load snapshots| P
    P -.implemented by.- F
    S -->|decide when due| D
    D -.implemented by.- H
    D -.implemented by.- L
```

The dependency direction is absolute:

```
client → simulation ← ai, persistence
              ↓
           shared
```

Nothing ever imports from `client`. `simulation` never imports from `ai`,
`persistence`, or `client` — they implement **ports** that `simulation`
defines. This is enforced structurally (workspace packages + TypeScript
project references), not by convention alone.

## Module Boundaries

| Package | Purpose | May depend on |
| --- | --- | --- |
| `@ai-civ/shared` | Foundational type contracts (`WorldSnapshot`, entities, events, time, RNG). Pure data + pure functions. Zero I/O. | — |
| `@ai-civ/simulation` | Engine: owns world state, advances ticks, runs systems, defines ports (`WorldRepository`, `DecisionProvider`). | shared |
| `@ai-civ/persistence` | Snapshot storage adapters (JSON files today; DB later). | shared, simulation |
| `@ai-civ/ai` | NPC decision providers (heuristic today; LLM-backed later) implementing the `DecisionProvider` port. | shared, simulation |
| `@ai-civ/client` | Three.js viewer. Reads state, renders it, owns nothing. | shared, simulation, ai |

Rules that keep boundaries real:

- All cross-package types come from `shared`. No re-declaring shapes locally.
- The engine is the **only writer** of world state.
- Snapshots contain plain serializable data — no class instances, no Maps, no functions.

## World State

`WorldSnapshot` (defined in `shared/src/world.ts`) is the complete world at an
instant: time, seed, RNG stream position, all entities, and a bounded recent
event log plus a total event counter.

Design consequences:

- **Persistence is trivial**: a snapshot is one JSON document.
- **Replay is possible**: store the initial snapshot + tick counts (and any
  external decision inputs) to reproduce history exactly.
- **Determinism is testable**: two engines with equal seeds must produce
  byte-identical snapshots after identical advances (enforced in tests).

## NPC Interiority (P002)

Inhabitants are no longer positions with names. Every `NpcEntity` carries
plain serializable interiority that survives save/load and determinism
comparison:

| Layer | Contract | Notes |
| --- | --- | --- |
| **Needs** | `Record<NeedKind, number>` (0 = satisfied, 100 = desperate): hunger, energy, safety, social, comfort, purpose | Decay every tick from central config (`simulation/src/config.ts`), scaled by traits |
| **Traits** | `socialDrive`, `appetite` multipliers | Minimal by design; only traits that already change behavior |
| **Goals** | `{type, target?, priority, status, timestamps}` bounded per NPC | Generated when needs cross the urgent threshold; deduped per target; reprioritized live; auto-complete on satisfaction; expire; history pruned |
| **Memories** | `{tick, type, summary, importance, relatedEntityIds, position?}` capped (default 32) | Vivid memories (importance ≥ 0.75) survive pruning; ordinary memories fade oldest-first |
| **Knowledge** | `{subject, predicate, object}` facts capped (default 64) | The mental map, learned by perception (`observeEnvironment`), may be stale |

The causal loop this enables:

```text
World state → perception/knowledge → need decay → goal generation
     ↑                                              ↓
world/NPC change ← action ← decision ← provider reads context
     ↓                                              ↓
memory + event ← consequence (eat/rest/socialize/explore) ←
```

Demonstrated end-to-end in `tests/integration/interiority-loop.test.ts`:
hunger rises → "satisfy hunger" goal → provider sends NPC to a known berry
grove → arrival consumes food, relieves hunger → memory recorded, world event
emitted, node depletes.

Key rules:

- **Internal ≠ global.** Need decay and goal bookkeeping stay internal; only
  meaningful episodes (ate, socialized, day boundaries) enter the world event
  log. Goal creation is recorded as a *memory*, not a world event.
- **Bounded everything**: goals, memories, knowledge, nearby entities,
  context slices all have configured caps; retention runs at decision points only.
- **Providers never see the world**, only `buildDecisionContext()`'s bounded
  projection (nearby entities ≤10, known entities ≤16, relevant memories ≤8,
  recent events ≤12). This keeps future LLM prompts bounded by construction.

## Living Environment (P003)

The world is no longer a static container. Time has texture and the
environment pushes back.

### Environmental time

`simulation/src/environment.ts` derives everything from the tick — no wall
clocks, no stored state, no drift: `periodOf` (night/morning/day/evening),
`isNightTick`, `ticksUntilSunrise/Sunset`, and `describeEnvironment()`.
Boundaries live in `SIM_CONFIG.dayCycle`: night [22..06), morning [06..11),
day [11..18), evening [18..22). The tick convention from P001 is unchanged:
Day N spans ticks `(N−1)×24+1 … N×24`; tick 0 is pre-first-day.

### Rest capability & recovery

Locations declare **amenities** (`LocationEntity.amenities`, e.g. `["rest"]`)
— capabilities, not types; systems and providers key off strings, so future
locations (markets, workshops) need no schema churn. NPCs perceive amenities
into knowledge (`offers` facts) and prefer them when exhausted
(`findRestTarget`). Resting inside a `rest` amenity radius multiplies relief
by `SIM_CONFIG.restAmenityBonus`; sleeping rough recovers at base rate.
A good sleep at a proper bed records an `"rested"` memory.

### Resource lifecycle

Resource nodes carry `amountRemaining` + optional `capacity`. Consumption
goes through `consumeResource(node, amount)` — validates availability,
clamps at zero, returns what was actually taken. Regeneration is configured
per resource *type*: rate (`regrowthPerTick`), batching interval
(`regrowthIntervalTicks`), ceiling (`capacity`). Types without a regrowth
entry are finite (stone never grows back). Depleting a node emits a notable
`resource-depleted` world event.

### Day/night influence

Night multiplies decay of energy (×1.6), safety (×2.5) and comfort (×1.8).
Behaviorally, nightfall flips idle preferences to rest, postpones
exploration goals ("too dark"), and marks the world with a daily
`night-began` event. This is the environmental signal future scheduling
systems (jobs, commutes, sleep schedules) will consume.

### Simulation tick ordering (authoritative)

```text
1.  Advance time one tick                    (engine.advance)
2.  Time boundary events                     day-began / night-began
3.  Environment: resource regeneration       regrowResources (batched by interval)
4.  Per NPC, in stable insertion order:
    4a. Need decay                           traits + day/night multipliers
    4b. Act on current plan                  movement; arrival consequences
                                             (eat -> consume+memory+events;
                                              socialize; rest relief; explore)
    4c. Decide when due                      plan expired or staggered slot:
        - goal maintenance                   complete/expire/generate/prioritize/prune
        - memory retention                   bounded storage
        - perception                         observeEnvironment -> knowledge
        - context build                      bounded DecisionContext
        - provider decision                  DecisionProvider port
        - plan commit                        decision -> NpcPlan (+goal link)
5.  Return new events                        AdvanceResult.newEvents
```

Ordering rules that must not change casually: decay precedes acting (needs
reflect the tick's passage before choices are made); acting precedes
deciding (plans finish or fail before new ones replace them); goal
maintenance precedes perception/context so providers always see fresh
priorities; persistence happens only on explicit `saveTo` outside the loop.



## Simulation Loop

One call to `engine.advance(ticks)` executes `ticks` discrete steps. Each step:

1. **Advance time** by one tick.
2. **Time boundary system** — emits day-start events when crossing boundaries.
3. **NPC decide phase** — for each NPC (stable insertion order): consult the
   `DecisionProvider` only if the NPC's plan expired or its staggered slot
   arrived. Decisions write a plan onto the NPC.
4. **NPC act phase** — execute plans (movement toward target positions),
   clamped to world bounds, emitting arrival events.

```mermaid
sequenceDiagram
    participant Caller as Client/Script/CI
    participant Eng as SimulationEngine
    participant AI as DecisionProvider
    participant W as WorldSnapshot

    Caller->>Eng: advance(1)
    Eng->>W: tick = tick + 1
    loop each npc (fixed order)
        alt plan expired or scheduled slot
            Eng->>AI: decide(world, npc, tick)
            AI-->>Eng: { action, duration }
            Eng->>W: npc.plan = plan
        end
        Eng->>W: move per plan, clamp bounds
        opt arrival
            Eng->>W: append arrival event
        end
    end
    Eng-->>Caller: { ticksAdvanced, newEvents }
```

Performance profile from the headless demo: 240 ticks with 5 NPCs ≈ 3 ms.
The loop is O(ticks × entities) with no allocations of consequence per entity.

## AI Integration

The constitution forbids per-frame LLM calls. The layered design:

```text
Fast deterministic simulation
          ↓
NPC state (needs decay, traits scale rates)
          ↓
Goal maintenance at decision points (generate / reprioritize / complete)
          ↓
Decision trigger (staggered across NPCs and ticks)
          ↓
Bounded DecisionContext built (perception → knowledge, memories, events)
          ↓
AI reasoning when appropriate  ← DecisionProvider port
          ↓
Plan / decision  (plain data on the NPC, linked to a goal)
          ↓
Deterministic action execution (movement; consequences on arrival)
          ↓
World state change (food consumed, social relief, energy restored)
          ↓
Memory / Event
```

Properties, all demonstrated in tests today:

- **Modular**: providers are classes behind one interface (`simulation/src/ports.ts`).
- **Provider-independent**: swapping `heuristic-v2` for an LLM provider changes zero simulation code.
- **Failure-tolerant**: with *no* provider injected, a built-in idle fallback keeps the civilization running indefinitely.
- **Throttled**: decisions happen on plan expiry or staggered schedule slots — never per frame, never all at once.
- **Observable**: every provider carries a stable `id`; decisions carry a free-text `reason`; goals and plans are visible in snapshots.
- *(future)* Async reasoning: long-running LLM calls will resolve outside the tick loop and commit plans when ready; the NPC keeps executing its previous plan meanwhile.

## Persistence

`WorldRepository` port (`save`, `load`) implemented today by
`JsonFileWorldRepository`: one pretty JSON file per world under `.data/worlds/`,
written atomically (tmp file + rename). Unknown ids return `null` instead of
throwing. Path-traversal attempts on ids are rejected.

*(future)* SQLite adapter, cloud sync, autosave-on-interval, snapshot deltas,
event-sourced full history for replay/analytics.

## Event System

Everything notable becomes a `WorldEvent`: typed, ticked, importance-rated,
optionally tied to subjects/participants, with structured `data`.

- The snapshot carries a **bounded window** (default 200) of recent events;
  `totalEventsEmitted` grows unbounded so "how much happened?" is always answerable.
- Consumers: client HUD, future digest generator ("what happened while you were away"),
  analytics, NPC memory formation.
- Event ids derive from tick + emission counter → deterministic and unique.

## Client ⇄ Simulation Communication

Today (P001): the client constructs its own engine instance and polls
`getWorldState()` / `getRecentEvents()` on an interval. The client holds no
authoritative state; refreshing the page rebuilds from the same seed.

*(future)* Options being kept open by this architecture:
- Same-process engine, event-driven UI updates instead of polling.
- Worker thread: engine off the main thread, message-passing snapshots/events.
- Separate server process: same ports, transport added. Because the client only
  knows the Simulation API, none of these require client rewrites beyond transport.

## Testing Strategy

| Layer | Location | What it proves |
| --- | --- | --- |
| Unit — contracts & utilities | `tests/shared/` | Time math, seeded RNG, id derivation |
| Unit — engine | `tests/simulation/` | Creation, spawning, ticking, bounded logs, twin-world determinism |
| Unit — persistence | `tests/persistence/` | Lossless round trip, atomicity contract, traversal safety |
| Unit — AI | `tests/ai/` | Deterministic decisions, bias bounds, AI-less operation |
| Integration | `tests/integration/` | Full create→advance→event→save→load→verify lifecycle; month-scale smoke benchmark |

Commands: `npm test` (vitest, seconds), `npm run typecheck` (strict TS across
all packages *and* test code), `npm run demo` (end-to-end headless proof).

## Future Scalability Strategy

- **Population growth**: current O(entities/tick) loop scales to thousands of
  NPCs before optimization is needed; LOD scheduling (per-NPC think intervals
  scaled by importance/distance) is the first lever and fits the existing
  staggered-slot design.
- **History growth**: bounded event windows already cap memory; full event
  sourcing moves to append-only storage without touching the core.
- **Parallelism**: systems read/write disjoint slices; the engine API allows
  sharding worlds across workers later. Deterministic RNG streams are per-NPC
  derivable (already used by the AI provider), enabling parallel decision-making.
- **Distribution**: the repository port abstracts storage location entirely.
