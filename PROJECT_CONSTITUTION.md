# Project Constitution

> This document is the highest authority in the repository. When a feature
> request, prompt, or convenience conflicts with this constitution, the
> constitution wins. Changes to this file require an explicit, documented
> decision (see `docs/decisions/`).

---

## Vision

We are building a **persistent 3D AI civilization simulator**: a real-time
world inhabited by autonomous simulated people whose lives, relationships,
jobs, businesses, organizations, resources, and decisions evolve over time —
whether or not anyone is watching.

The defining experience is:

> **Leave the world alone. Come back later. Something happened.**

The 3D client is a *window into* the simulation, not the simulation itself.
The product is the civilization; the rendering is optional.

## Core Experience

- The world exists and progresses independently of observation.
- Events that occurred while you were away are discoverable — through world
  state, an event history, and the memories of its inhabitants.
- Inhabitants are not chatbots with legs. They are driven by needs, goals,
  and their environment; conversation (when it arrives) is one expression of
  a deeper simulation, never a substitute for it.
- Outcomes are earned by systems interacting, not authored by scripts.

## Design Principles

1. **Emergence over scripting.** Interesting stories must arise from system
   interactions. If something interesting requires a hardcoded narrative, it
   does not belong in the core.
2. **Simulation over presentation.** Simulation correctness outranks visual
   polish. A plain but honest world beats a beautiful fake.
3. **Persistence is sacred.** World state survives restarts, crashes, and
   version upgrades. Saves are versioned (`schemaVersion`) and migrations are
   explicit.
4. **Modularity.** Simulation, AI, persistence, and client are separate
   packages with one-way dependencies enforced at build time. Cross-module
   reach-ins are bugs.
5. **Testability.** Every simulation behavior must be testable headlessly,
   without a renderer, network, or AI provider. If it can't be tested
   headlessly, it's architected wrong.
6. **Observability.** Notable happenings become events. Systems expose their
   decisions. A world you cannot inspect is a world you cannot trust or debug.
7. **Performance as a feature.** The simulation targets thousands of
   inhabitants on commodity hardware. Per-tick cost must stay predictable;
   benchmarks live in CI-adjacent tests.
8. **AI is a reasoning layer, not a heartbeat.** LLMs are consulted sparingly
   and asynchronously when NPCs genuinely need to reason. The deterministic
   simulation must run fully, indefinitely, with zero AI calls.
9. **Determinism where practical.** Same seed + same inputs + same advances =
   same world. Randomness is seeded and serializable. Nondeterminism must be
   isolated, justified, and documented.
10. **Replaceable AI providers.** Providers implement a port
    (`DecisionProvider`). Heuristics today, LLM vendors tomorrow, local models
    after that. No provider may be load-bearing for world stability.

## Non-Goals (five-day sprint)

We are explicitly NOT building:

- AAA graphics, character animation, lip sync, or photorealistic anything.
- MMO-scale networking or any real-time multiplayer.
- Perfect human psychology or scientifically validated behavior models.
- Realistic physics. Movement is abstract; collisions are approximate at best.
- Production infrastructure: no k8s, no managed databases, no auth systems.
- Every civilization system at once (law, culture, religion, science… all later).
- Natural-language player interaction with NPCs (a later concern).
- Autonomous self-modification of the codebase.

Adding any of these early — before the simulation core is proven — violates
this constitution.

## Five-Day Definition of Success

The prototype succeeds if, at the end of the sprint:

1. **It persists.** You can create a world, close everything, return later,
   and see exactly what changed while you were gone (event digest + world diff).
2. **It lives unattended.** Left running headless for hours, the world keeps
   advancing without errors, memory growth stays bounded, and events keep
   accruing meaning.
3. **Inhabitants have inner structure.** NPCs carry needs/goals that produce
   observable, varied daily routines — not identical synchronized drones.
4. **AI degrades gracefully.** With the AI provider disabled mid-run, the
   civilization continues via deterministic fallbacks; with it enabled,
   reasoning visibly improves decisions without stalling ticks.
5. **A viewer exists.** A browser client shows the living world and lets you
   inspect any inhabitant's state and recent history.
6. **It is verifiable.** `npm test` proves world creation, tick determinism,
   persistence round-trips, and AI fallback behavior — green, in seconds.

If a stranger can leave the tab open, come back tomorrow, and tell you a true
story about someone they never met — we have succeeded.
