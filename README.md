# AI Civilization

A persistent 3D AI civilization simulator.

> **Leave the world alone. Come back later. Something happened.**

Autonomous simulated people — with lives, needs, and decisions — inhabit a
world that keeps running whether or not anyone is watching. The 3D client is
just your window into it; the simulation is the product.

- [Project Constitution](PROJECT_CONSTITUTION.md) — vision, principles, non-goals
- [Architecture](ARCHITECTURE.md) — system design, boundaries, diagrams
- [Development Guide](DEVELOPMENT.md) — rules for contributors and coding agents

## Current Status

**P001 (bootstrap) complete** — the foundation is laid: working simulation
core, persistence, deterministic AI seam, minimal 3D viewer, full test suite.
This is the first of ~130 planned development prompts (`prompts/`).

### Implemented

- Headless simulation engine: discrete ticks, seeded deterministic RNG,
  day/night time model, bounded event log
- **Living environment**: four time periods (night/morning/day/evening) with
  configurable boundaries; night raises energy/safety/comfort pressure and
  shifts NPC behavior toward resting; resource nodes with capacity,
  consumption and per-type regrowth (some resources finite); depletion and
  dusk marked in the world's event history
- **NPC interiority**: six needs (hunger, energy, safety, social, comfort,
  purpose) with trait-scaled decay; goals generated from urgency with
  priorities, completion and deduplication; persistent memories with
  importance-based retention; a knowledge ("mental map") system learned by
  perception — all serializable
- A working consequence loop: hunger → food-seeking goal → travel to known
  berry groves → eating relieves hunger and depletes the grove → regrowth
  over days; exhaustion → rest goal → travel to the Hearth Camp amenity →
  faster recovery + "rested" memory; loneliness → seeking company
- Foundational contracts for worlds, entities (NPCs, locations, resources,
  items, organizations), events, and simulated time (schema v2 with v1 migration)
- Persistence via atomic JSON world files (save/load round-trip verified)
- Pluggable NPC decision port fed a bounded decision context, with a
  deterministic heuristic provider and a built-in no-AI fallback — the
  civilization runs with zero AI configured, at zero cost
- Three.js client reflecting the world: day/night lighting cycle, rest-state
  NPC visuals, resource fill indicators, and a debug panel (time/period,
  needs bars, goals, actions, resource levels)
- 89 passing tests incl. twin-world determinism, causal-loop integration,
  environmental rhythm, and v1→v2 save migration

### Planned (not yet built)

- Weather/temperature layers on top of the environmental state abstraction
- Personality depth beyond `socialDrive`/`appetite`
- LLM-backed decision providers behind the existing port
- "What happened while you were away" digest & world diffs
- Procedural settlements and terrain; richer movement/pathing
- Inventory, economy and ownership on top of the resource system
- Jobs, work schedules and daily routines built on the period signal
- See `prompts/` roadmap notes as prompts land.

## Technology Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Language | TypeScript (strict) | Fast iteration for agent-driven dev; types as executable contracts at every boundary |
| Runtime | Node.js ≥ 22 + browser | One language headless *and* client-side |
| Simulation | Custom, dependency-free package | The core must stay testable, portable, and fast without framework lock-in |
| Rendering | Three.js + Vite | Most mature web 3D stack; instant reload during client work |
| Tests | Vitest | Native TS/ESM, workspace-friendly, seconds-fast |

Full rationale: `docs/decisions/0001-technology-stack.md`.

## Getting Started

```bash
npm install        # install all workspace packages
```

### Run

```bash
npm run demo       # headless: simulate 10 days, save/load, verify determinism
npm run dev        # build packages, then open the 3D client (http://localhost:5173)
```

### Test & Verify

```bash
npm test           # unit + integration tests
npm run typecheck  # strict typecheck across all packages and tests
```

## Project Structure

```text
/
├── shared/        @ai-civ/shared       foundational type contracts (zero deps)
├── simulation/    @ai-civ/simulation   engine core: ticks, systems, ports
├── persistence/   @ai-civ/persistence  WorldRepository adapters (JSON files)
├── ai/            @ai-civ/ai           DecisionProvider implementations
├── client/        @ai-civ/client       Three.js viewer (owns nothing)
├── tests/         vitest suite mirroring the above + integration
├── scripts/       headless demo / utility entry points
├── docs/decisions/  architecture decision records
├── prompts/       this repo's own development prompt history
└── PROJECT_CONSTITUTION.md · ARCHITECTURE.md · DEVELOPMENT.md
```

Dependency direction is one-way and enforced:
`client → simulation ← ai · persistence`, all on top of `shared`.

## Development Status

Pre-alpha prototype under active agent-driven development via structured
prompts. Expect breaking changes to world schema between versions until v0.2;
`saves are versioned` (`schemaVersion`) so migration will be explicit.

## License

[MIT](LICENSE)
