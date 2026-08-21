# ADR 0004 — Living Environment: Time Periods, Rest Amenities, Resource Regeneration

- Status: accepted
- Date: 2026-08-21
- Deciders: P003 agent

## Context

After P002, NPCs had interiority but the world itself was inert: no time
texture, no environmental feedback, resources only depleted. The P003 prompt
requires an environmental feedback loop (time → conditions → behavior →
consumption → regeneration → world change) while keeping the tick/day
convention of P001 intact and the simulation deterministic and $0-cost.

## Decisions

1. **Time periods are derived, never stored.** `environment.ts` computes
   period/night/hour from the tick alone. Boundaries are explicit config
   (`dayCycle.morningEndHour` etc.), matching the reference clock: night
   [22..06), morning [06..11), day [11..18), evening [18..22). The P001 day
   convention is untouched.
2. **Location capabilities over location types.** `amenities: string[]`
   replaces any enum of location kinds. "rest" exists today; future systems
   add strings without schema migrations. Providers learn amenities as
   knowledge facts (`offers` predicate).
3. **Rest quality differs by place.** Sleeping inside a `rest` amenity
   radius multiplies relief by `restAmenityBonus` (2.2); rough sleeping is
   base rate. Waking rested at an amenity records a memory — interiority
   keeps absorbing consequences.
4. **Resources: generic consume, per-type regrowth.** All consumption flows
   through `consumeResource()` (validated, clamped, returns taken amount).
   Regeneration config keys off resource *type* with rate × batching
   interval, capped at node `capacity`; types without entries are finite.
   Node capacity is an optional field — v2 saves without it keep loading
   (treated as full at current amount), so **no schema bump was required**.
5. **Night is a behavioral signal, not just arithmetic.** Decay multipliers
   make darkness costly; the provider treats night-time idling as resting,
   defers exploration, and the world logs one `night-began` event per dusk.
   This is deliberately the *minimal scheduling hook* later prompts need.

## Consequences

- Environmental state costs zero persistence bytes (fully derivable) —
  saves stay small and mid-phase save/load is trivially correct.
- Balance tuning now has one home (`SIM_CONFIG`: rates, multipliers,
  regrowth, thresholds) enabling future dedicated balance prompts.
- The bidirectional loop is proven: hunger ↔ food nodes (with regrowth),
  tiredness ↔ rest spots, night ↔ activity levels.

## Verification

89 tests including: period/boundary math at default and non-default
ticksPerDay; decay-multiplier unit tests; amenity-vs-rough recovery;
rested-memory formation; consumption validation/clamping; regrowth caps,
intervals and finite types; depletion events; dusk-event rhythm; save/load
mid-night equivalence; 15-day twin-world determinism with full environment.
