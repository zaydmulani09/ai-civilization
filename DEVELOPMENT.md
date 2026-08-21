# Development Guide

> Rules for every agent and human modifying this repository. These exist to
> protect the architecture across ~130 prompts of development. When in doubt,
> re-read `PROJECT_CONSTITUTION.md` — it outranks everything, including this file.

---

## Before Modifying Code

1. **Inspect the existing architecture.** Read `ARCHITECTURE.md` and skim the
   package you are about to touch plus its dependencies (see the dependency
   table there). Understand *why* a boundary exists before crossing it.
2. **Search before you build.** Grep for existing implementations of what you
   need (`Grep`/`glob` for symbols, types, event types). Duplicated
   functionality is a defect even when it works.
3. **Check the contracts.** Cross-package shapes live in `shared/src`. If your
   change alters them, it is a breaking-contract change: bump nothing silently,
   document it in an ADR under `docs/decisions/`.
4. **Read recent history.** `git log --oneline -20` and existing ADRs prevent
   re-litigating settled decisions.

## During Implementation

### Boundaries

- Respect the dependency direction: `client → simulation ← ai/persistence`,
  all resting on `shared`. Never import upward or sideways around a port.
- The engine is the only writer of world state. External code reads snapshots;
  mutations go through engine APIs.
- Snapshots stay plain serializable data. No classes, Maps, Sets, or functions
  inside `WorldSnapshot`.

### Craft

- Prefer explicit interfaces over clever inference at package seams.
- New behavior gets a test that fails without it. Tests must run headlessly:
  no renderer, network, or AI provider required.
- Determinism is a feature. Any new randomness flows through the seeded RNG
  (`shared/src/rng.ts`) and must be reflected in serializable state. Note that
  vitest does **not** typecheck — `npm run typecheck` is the only TS gate, so
  never trust a green test run alone (P002 caught a Set<string>.has(obj) bug
  this way).
- All simulation tuning lives in `simulation/src/config.ts`. Magic numbers in
  systems are defects; rates/weights/caps/thresholds go in config.
- Internal NPC state changes (needs, goals, memories) are NOT world events.
  The global event log is for meaningful episodes only — flooding it degrades
  every consumer.
- Avoid premature optimization; do avoid obviously quadratic per-tick work.
  Bounded collections stay bounded: new per-NPC arrays need a cap + retention story.
- Avoid adding dependencies. Each one needs justification in the PR/prompt
  notes; zero-dependency pure TypeScript is the default.

### AI layer rules

- Never call an LLM inside the tick loop. Decisions arrive via
  `DecisionProvider`; long-running reasoning belongs outside the loop with
  plans committed on completion.
- Providers see only the bounded `DecisionContext` — never the world snapshot.
  If a provider needs more world knowledge, extend the context builder with a
  bounded slice, not a raw reference.
- Every provider needs a deterministic fallback path so civilization survives
  provider outages (see `ai/src/deterministic-provider.ts`).

## Before Completion

Run, in order, from the repo root:

```bash
npm test         # full vitest suite
npm run typecheck  # strict TS: all packages + tests/scripts
```

Both green is the minimum bar. Then:

1. **Inspect changed files** (`git status`, `git diff`). No stray files, no
   debug leftovers, no secrets (keys/tokens/.env) ever staged.
2. **Fix regressions you caused**, including doc drift: if you changed the
   architecture, update `ARCHITECTURE.md`/README in the same change.
3. **Commit meaningfully**: imperative subject ≤ 50 chars
   (conventional-commit style preferred), body explaining *why* when not obvious.

## Adding a New Package

Rare and deliberate. Requires: a one-line purpose, an entry in the ARCHITECTURE
module table, explicit dependency list, tsconfig project reference, workspace
entry, and an ADR explaining why existing packages were insufficient.

## Conventions

- TypeScript strict mode everywhere; `verbatimModuleSyntax` on (use
  `import type`); ESM only; relative imports carry `.js` extensions.
- Names: packages `@ai-civ/<name>`; files kebab-case; types PascalCase.
- Comments explain *why*, never *what*. Doc comments live on exported contracts.
- World-schema changes bump `schemaVersion` and add a migration note in an ADR —
  saves are sacred (constitution §3).
