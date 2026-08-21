# ADR 0002 — Simulation ≠ Rendering: State Ownership & Ports

- Status: accepted
- Date: 2026-08-21
- Deciders: P001 bootstrap agent

## Context

The defining product behavior — *the world progresses unattended* — fails if
world state lives inside the renderer, or if ticks require a GPU/frame loop.
Most game-framework approaches entangle these; we needed the opposite from
line one.

## Decision

1. World state is a plain serializable snapshot (`WorldSnapshot`), owned by
   `SimulationEngine` as the single writer.
2. The client constructs/polls the engine through its public API only
   (`getWorldState`, `getRecentEvents`, `advance`). It holds no authoritative
   state; it can die and be reborn without harming the civilization.
3. Storage and AI are ports defined by the simulation
   (`WorldRepository`, `DecisionProvider`) and implemented outward:
   `persistence` → repository, `ai` → providers. Dependency arrows never point
   into the simulation core.
4. Everything simulation-shaped must run under vitest in Node with no DOM,
   no network, no provider.

## Consequences

- Persistence, replay, benchmarking, accelerated time, and headless CI come
  free — they are all just "call the engine without a client."
- Transport evolution (same-process → worker thread → server) requires no
  simulation changes and minimal client changes.
- Cost: some indirection (ports) and a discipline rule ("engine is the only
  writer") that reviewers and future prompts must uphold.

## Verification

Enforced today by: workspace dependency graph (project references),
twin-world determinism tests, save/load round-trip tests, AI-less operation
test, and the headless demo script.
