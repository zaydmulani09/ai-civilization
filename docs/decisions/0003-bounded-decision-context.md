# ADR 0003 — Bounded Decision Context, NPC Interiority Schema v2

- Status: accepted
- Date: 2026-08-21
- Deciders: P002 agent

## Context

P001 providers received the entire `WorldSnapshot` when deciding. That was
acceptable while NPCs had no interiority; P002 adds needs, goals, memories,
knowledge, and traits, making whole-world context both a performance hazard
(O(entities) per decision) and a future LLM prompt-size bomb. Additionally,
interiority changes the save format.

## Decisions

1. **Schema version 2** — `NpcEntity` gains `traits`, `needs`, `goals`,
   `memories`, `knowledge`, and per-NPC id counters. `SimulationEngine.fromSnapshot`
   migrates v1 worlds in place (calm defaults: neutral traits, low needs,
   empty interiority). Newer/unknown versions are rejected loudly.
2. **Providers receive a bounded projection**, not the world:
   `buildDecisionContext()` assembles self (with interiority), active goals,
   needs sorted by urgency, nearest ≤10 perceived entities, ≤16 known
   entities from the mental map, ≤8 relevant memories (importance×recency),
   and ≤12 recent world events. Perception (`observeEnvironment`) is the only
   teacher of knowledge and runs solely at decision points.
3. **Decisions carry intent**: `{action, purpose, durationTicks,
   targetEntityId?, goalId?, reason}` — linking plan to goal lets the engine
   complete/abandon goals from consequences, and `reason` gives observability.
4. **Memory retention**: cap 32; vivid memories (importance ≥ 0.75) exempt;
   ordinary memories forgotten oldest-first; applied at decision points only.
5. **All tuning centralized** in `simulation/src/config.ts` (rates, weights,
   thresholds, caps, consumption amounts) — no magic numbers in systems.

## Consequences

- Provider prompt/token budgets become computable today instead of "someday".
- Old saves keep loading (constitution §3 honored); the migration path is
  explicit, tested, and extensible to future versions.
- The heuristic provider ("heuristic-v2") now behaves need-aware: seek known
  food when hungry, rest when exhausted, socialize when lonely, explore for
  purpose — with zero external calls, preserving the $0 budget.

## Verification

Twin-world determinism with interiority, save/load byte-equality including
interiority, v1→v2 migration test, retention determinism/caps, bounded
context structural checks, full causal-loop integration test
(hunger → goal → travel → eat → relief → memory + event).
