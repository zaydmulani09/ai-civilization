# P003 — Living Environment: Time, Day/Night, Rest & Resource Regeneration

> Status: executed 2026-08-21. Finalized prompt as run.

## Mission

Continue development of the AI Civilization project from the completed P002 foundation.

P001 established the architecture.

P002 established NPC interiority:

* needs
* goals
* memories
* knowledge
* decision context
* deterministic decision-making
* NPC state persistence

P003 now introduces the first meaningful **environmental feedback loop**.

The world should no longer be a static container in which NPCs exist.

The environment itself should change over time, and those changes should affect NPC behavior.

The central loop for this prompt is:

```text
WORLD TIME
    ↓
DAY / NIGHT
    ↓
ENVIRONMENTAL CONDITIONS
    ↓
NPC NEEDS / AVAILABLE ACTIONS
    ↓
NPC BEHAVIOR
    ↓
RESOURCE CONSUMPTION
    ↓
RESOURCE REGENERATION
    ↓
WORLD STATE CHANGES
    ↓
NPCS RESPOND
```

The objective is NOT to build the complete civilization yet.

The objective is to establish a robust environmental foundation that later systems can build upon.

---

# HARD CONSTRAINT — $0 BUDGET

The project must remain completely free to develop and run.

Allowed:

* existing open-source dependencies
* existing local tooling
* free/local computation
* optional free Groq API access if already available

Not allowed:

* paid APIs
* paid cloud services
* paid databases
* paid asset stores
* subscriptions
* billing-dependent functionality

## Groq

Groq may be used as an **optional** AI provider if a usable free API key already exists in the environment.

It must:

* remain behind the existing `DecisionProvider` abstraction
* never be required for the simulation
* never be the only way NPCs can make decisions
* read credentials only from environment variables
* never expose credentials in logs/source/commits
* gracefully fall back to deterministic behavior

Do not add a dependency on Groq merely because it is available.

P003 should primarily use deterministic simulation.

---

# IMPORTANT — INSPECT BEFORE MODIFYING

The previous agent reported that P003 work has already begun locally but has NOT been committed.

Therefore:

## Before writing new code:

1. Inspect the current Git status.
2. Inspect every uncommitted change.
3. Determine which changes appear to belong to P003.
4. Compare those changes against this prompt.
5. Preserve useful P003 work.
6. Revert or remove accidental/out-of-scope changes if appropriate.
7. Do not discard meaningful work from P002.
8. Do not reset the entire repository.

The repository currently contains a completed P002 commit:

`78b0898`

Do not rewrite or alter that historical commit.

P003 should build on top of it.

---

# PART 1 — AUDIT EXISTING TIME SYSTEM

Inspect the current simulation time implementation from P001/P002.

Understand:

* ticks
* days
* hours
* minutes if present
* day boundaries
* simulation speed
* persistence
* deterministic behavior

P001 established a documented convention:

> Day N spans ticks `(N−1)×24+1 … N×24`; tick 0 is pre-first-day.

Do not casually change this semantic.

If a change is genuinely necessary, document it as an architectural decision and update all affected tests.

---

# PART 2 — FORMALIZE WORLD TIME

Create a clean time abstraction capable of answering questions such as:

```text
What day is it?
What hour is it?
Is it daytime?
Is it nighttime?
How far into the day are we?
How long until sunrise?
How long until sunset?
```

The exact API is up to the existing architecture.

The system should be:

* deterministic
* serializable
* testable
* independent of wall-clock time

The simulation must NOT depend on the computer's actual clock.

---

# PART 3 — DAY/NIGHT CYCLE

Implement a deterministic day/night cycle.

Choose sensible prototype values.

For example:

```text
00:00 — midnight
06:00 — morning
12:00 — midday
18:00 — evening
22:00 — night
```

The exact thresholds are configurable.

Do not hard-code day/night checks throughout the project.

Create a centralized concept for environmental time periods.

At minimum support:

* night
* morning
* day
* evening

The simulation should be able to determine the current period from simulation time.

---

# PART 4 — ENVIRONMENTAL STATE

Introduce an environmental/world-condition representation.

The environment should eventually be capable of representing:

* time period
* weather
* temperature
* visibility
* resource conditions

For this prompt, only implement what is necessary.

At minimum:

```text
Time period
Day/night state
Basic environmental conditions
```

Do not build a full weather engine yet.

Do not introduce unnecessary complexity.

---

# PART 5 — NPC REST BEHAVIOR

P002 gave NPCs energy-related needs.

Now make the environment influence behavior.

NPCs should recognize when resting is appropriate.

Example:

```text
Energy becomes low
        ↓
Rest goal generated
        ↓
NPC searches for suitable rest location
        ↓
NPC moves/rests
        ↓
Energy recovers
        ↓
Rest goal completes
        ↓
NPC records meaningful memory/event where appropriate
```

Do NOT build sophisticated pathfinding yet if the current world does not support it.

Use the simplest architecture compatible with the current simulation.

---

# PART 6 — REST LOCATIONS

Introduce the concept of a location where an NPC can rest.

A rest location could initially be:

* home
* designated rest spot
* other future location types

Do not create a complete housing system yet.

The important abstraction is:

```text
Rest-capable location
        ↓
NPC can satisfy energy need
```

Locations should expose capabilities rather than requiring the NPC system to know every location implementation.

For example, conceptually:

```text
LocationCapability:
    REST
```

The exact implementation is up to the architecture.

---

# PART 7 — REST RECOVERY

Implement deterministic energy recovery.

Rest should:

* reduce energy need
* consume simulation time
* complete a goal
* create appropriate state changes
* work deterministically

Avoid allowing NPCs to instantly recover all energy in one tick unless that is intentionally configured.

Use centralized configuration for recovery rates.

---

# PART 8 — DAY/NIGHT EFFECTS ON NPCS

Day/night should influence NPC behavior.

At minimum:

### During daytime

NPCs should generally be more likely to:

* perform normal activities
* travel
* seek resources
* pursue goals

### During nighttime

NPCs should generally be more likely to:

* rest
* remain near safe locations
* reduce unnecessary activity

Do NOT implement complex schedules yet.

This is the beginning of the scheduling architecture.

Future prompts will introduce:

* jobs
* work schedules
* commuting
* businesses
* sleep schedules
* social routines

P003 should only establish the environmental signal that those systems will use.

---

# PART 9 — RESOURCE SYSTEM

P001 established resource-related contracts.

Now create the beginning of a dynamic resource system.

Resources should have:

* identity
* quantity
* location
* capacity where appropriate
* regeneration rules where appropriate

Do not build the economy yet.

Resources are currently environmental simulation elements.

Examples:

```text
Food
Water
Wood
Stone
```

Only implement a small subset initially.

---

# PART 10 — RESOURCE CONSUMPTION

Create a generic mechanism for consuming a resource.

Conceptually:

```text
Resource
    ↓
consume(amount)
    ↓
quantity decreases
    ↓
event generated when meaningful
```

Consumption must:

* validate availability
* prevent negative quantities
* be deterministic
* produce meaningful events where appropriate

Do not yet implement:

* money
* prices
* markets
* businesses
* supply chains

Those come later.

---

# PART 11 — RESOURCE REGENERATION

Implement deterministic regeneration for appropriate environmental resources.

For example:

```text
Forest resource
    ↓
time passes
    ↓
wood quantity regenerates
```

or:

```text
Food source
    ↓
time passes
    ↓
food quantity recovers
```

Resources should have configurable:

* regeneration rate
* maximum capacity
* regeneration interval

Do not allow every resource to regenerate automatically.

Some resources may eventually be finite.

Design the abstraction so future resource types can choose their behavior.

---

# PART 12 — ENVIRONMENTAL FEEDBACK LOOP

Create at least one complete working loop.

For example:

```text
Resource available
      ↓
NPC becomes hungry
      ↓
NPC identifies food opportunity
      ↓
NPC performs food-related action
      ↓
Resource consumed
      ↓
NPC hunger decreases
      ↓
Resource quantity decreases
      ↓
Time passes
      ↓
Resource regenerates
```

And another:

```text
Energy becomes low
      ↓
Rest goal generated
      ↓
NPC finds rest location
      ↓
NPC rests
      ↓
Energy recovers
      ↓
NPC resumes activity
```

The exact implementation should fit the current simulation architecture.

The point is to prove that **world state and NPC state interact bidirectionally**.

---

# PART 13 — SIMULATION SYSTEM ORDER

Inspect the existing simulation tick architecture.

Establish a clear order for environmental and NPC systems.

For example:

```text
1. Advance time
2. Update environment
3. Regenerate resources
4. Update NPC needs
5. Generate/update goals
6. Build decision contexts
7. Make decisions
8. Execute actions
9. Record events/memories
10. Persist when requested
```

Do not blindly implement this exact order.

Determine the correct ordering for the existing architecture.

Document the final ordering in `ARCHITECTURE.md`.

This ordering will become extremely important as more systems are added.

---

# PART 14 — EVENT SYSTEM

Integrate meaningful environmental events with the existing event architecture.

Potential events:

* day began
* night began
* resource consumed
* resource regenerated
* NPC began resting
* NPC finished resting

Do not generate an event for every tiny internal state change.

The global event log should remain useful for understanding the world's history.

---

# PART 15 — PERSISTENCE

Ensure the following survive save/load:

* simulation time
* day/night state derivation
* environmental state
* resource quantities
* resource regeneration state if necessary
* NPC energy
* NPC rest state
* active goals
* relevant environmental events

Test save/load in the middle of:

* daytime
* nighttime
* resource depletion
* resource regeneration
* NPC rest

After loading, the simulation must continue correctly.

---

# PART 16 — DETERMINISM

Preserve the existing deterministic simulation guarantees.

Given identical:

* initial world
* random seed
* configuration
* simulation inputs

the simulation should produce equivalent results.

Do not use:

* `Date.now()`
* uncontrolled randomness
* random UUID generation inside deterministic simulation paths
* asynchronous timing as a simulation input

unless the existing architecture explicitly isolates those mechanisms from deterministic state.

Use the existing RNG abstraction.

---

# PART 17 — 3D CLIENT

This prompt is NOT a graphics-polish prompt.

However, the 3D client should begin reflecting environmental state.

At minimum, if practical:

### Day/night

Change lighting/environment based on simulation time.

For example:

```text
Day → brighter environment
Night → darker environment
```

### NPC state

Make it possible to visually distinguish:

* active NPC
* resting NPC

### Resources

If resources already have a visual representation, expose quantity/state.

Do not spend significant time creating detailed assets.

Use simple procedural/geometric representations.

No paid assets.

---

# PART 18 — DEBUGGING / OBSERVABILITY

Add enough debug information to understand the simulation.

Useful information includes:

```text
Simulation Day
Simulation Hour
Time Period

NPC:
    Energy
    Hunger
    Current Goal
    Current Action

Resources:
    Quantity
    Capacity
```

If the existing client already has a debug UI, extend it.

Otherwise use a simple development panel or headless output.

The goal is to make future agent development easier.

---

# PART 19 — TESTING

Add tests for:

## Time

* hour/day calculations
* day boundaries
* day/night transitions
* deterministic time advancement

## Environment

* period detection
* environmental state
* persistence

## Rest

* rest location capability
* energy recovery
* rest goal completion
* deterministic behavior

## Resources

* creation
* consumption
* insufficient quantity
* bounds
* regeneration
* capacity
* persistence

## Integration

Test:

```text
time
 ↓
environment
 ↓
NPC need
 ↓
goal
 ↓
decision
 ↓
action
 ↓
state change
```

## Determinism

Run two equivalent worlds and verify that environmental changes match.

## Save/load

Verify that loading a world in the middle of a simulation produces equivalent future behavior.

---

# PART 20 — PERFORMANCE

The project will eventually need hundreds or potentially thousands of simulated NPCs.

Do not optimize prematurely.

However:

* avoid unbounded resource lists
* avoid scanning every world object unnecessarily
* avoid expensive calculations every tick unless needed
* keep environmental systems modular
* avoid unnecessary allocations in hot simulation paths

Prefer straightforward deterministic systems.

---

# PART 21 — ZERO-COST AUDIT

Before completing P003:

Inspect dependency changes.

Confirm:

* no paid dependencies
* no paid API requirements
* no paid hosting requirements
* no paid assets
* no billing requirement
* no mandatory Groq usage

If Groq is already configured, it may remain available as an optional provider.

The core simulation must work without it.

---

# PART 22 — DOCUMENTATION

Update:

`ARCHITECTURE.md`

Document:

* simulation system ordering
* time/environment architecture
* day/night abstraction
* resource lifecycle
* rest capability
* environmental feedback loop

Update:

`README.md` if meaningful user-visible behavior changed.

Create an ADR if a significant architectural decision was required.

Archive this prompt as:

`prompts/003-living-environment.md`

---

# PART 23 — GIT

Before committing:

1. inspect all changes
2. remove accidental/out-of-scope changes
3. inspect dependencies
4. verify no secrets
5. run tests
6. run typecheck
7. run build
8. run the headless demo
9. verify the 3D client still builds/runs

Then create:

`feat: add living environment systems`

Commit the completed P003 work.

Push to the existing GitHub repository.

Do NOT create another repository.

---

# COMPLETION CHECKLIST

Do not consider P003 complete until:

* [ ] Existing uncommitted P003 work audited
* [ ] P002 history preserved
* [ ] No paid dependencies introduced
* [ ] Simulation time formalized
* [ ] Day/night cycle implemented
* [ ] Environmental state implemented
* [ ] Rest locations implemented
* [ ] NPC rest behavior implemented
* [ ] Energy recovery implemented
* [ ] Day/night influences NPC behavior
* [ ] Resource representation implemented
* [ ] Resource consumption implemented
* [ ] Resource regeneration implemented
* [ ] Environmental feedback loop demonstrated
* [ ] Simulation system ordering documented
* [ ] Events integrated
* [ ] Persistence updated
* [ ] Determinism preserved
* [ ] 3D environment reflects day/night where practical
* [ ] Debug observability improved
* [ ] Tests added
* [ ] All tests pass
* [ ] Typecheck passes
* [ ] Build passes
* [ ] Demo passes
* [ ] Documentation updated
* [ ] P003 archived
* [ ] No secrets committed
* [ ] Git commit created
* [ ] Changes pushed to GitHub
* [ ] Worktree clean

---

# FINAL REPORT

When finished, report exactly:

## 1. Environment

What environmental systems were added.

## 2. NPC Behavior

How time/environment now affects NPCs.

## 3. Resources

What resources exist and how consumption/regeneration works.

## 4. Simulation Order

Report the final simulation tick ordering.

## 5. 3D Client

Report any visual environmental changes.

## 6. Cost

Confirm the project remains completely runnable without paid services.

## 7. Tests

Report exact test count/results.

## 8. Verification

Report typecheck/build/demo results.

## 9. GitHub

Report commit hash and push status.

## 10. Issues

List unresolved issues.

## 11. P004 Recommendation

Recommend the single highest-leverage next objective.

Do NOT begin P004 automatically.

**P003 ends here.**
