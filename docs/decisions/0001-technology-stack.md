# ADR 0001 — Technology Stack

- Status: accepted
- Date: 2026-08-21
- Deciders: P001 bootstrap agent

## Context

A ~130-prompt, multi-day build of a persistent civilization simulator with a
3D viewer. Environment: Windows 11, Node 24 + npm 11 (no pnpm/bun), Python
3.14, Rust 1.95, Java 23, Git 2.53, gh CLI authenticated. Constraints:
real-time 3D, headless simulation, fast iteration by AI agents, cross-platform,
testable.

## Options Considered

| Option | Verdict |
| --- | --- |
| **TypeScript + Three.js + Vite** (chosen) | One language across sim/client; instant iteration; huge ecosystem; strict types as contracts; browser-native distribution |
| Rust + Bevy | Excellent perf and ECS discipline, but compile cycles slow agent iteration; web delivery via WASM adds friction; hiring/prompting surface smaller |
| Python + Panda3D/Ursina | Fast to write, too slow per-tick at target populations; weak real-time 3D story |
| Unity/Godot (C#/GDScript) | Strong rendering, but state lives inside engine abstractions — hostile to the "simulation owns state, client is optional" rule; heavier CI |

## Decision

TypeScript monorepo (npm workspaces + project references):

- `@ai-civ/shared` — pure type contracts, zero dependencies
- `@ai-civ/simulation` — dependency-free engine core, runs in Node/browser
- `@ai-civ/persistence`, `@ai-civ/ai` — port implementations
- `@ai-civ/client` — Vite + Three.js thin viewer

## Rationale Against Criteria

1. **Available tooling**: Node 24 present; nothing new to install.
2. **Real-time 3D**: Three.js is battle-tested WebGL; client stays thin.
3. **Dev speed**: no compile wait beyond `tsc -b` (seconds); hot reload via Vite.
4. **Agent-friendliness**: TS is the best-tooled language for LLM coding agents (types self-document constraints).
5. **Cross-platform**: browser target by default; Node for headless.
6. **Maintainability**: strict TS + enforced workspace boundaries.
7. **Rendering/simulation split**: separate packages make the split structural, not aspirational.
8. **Headless simulation**: the simulation package has zero I/O deps; vitest + node run it anywhere.

Performance: P001 demo does 240 ticks / 5 NPCs in ~3 ms. The hot loop is plain
data manipulation; if populations demand more later, workers/WASM can be added
behind the same API — an escape hatch, not a bet placed today.

## Consequences

- Numeric-heavy code must watch allocation churn as populations grow (profile before optimizing).
- Single-language stack keeps prompts focused on architecture, not toolchain bridging.
