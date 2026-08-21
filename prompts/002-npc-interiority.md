# P002 — NPC Interiority: Needs, Goals, Memory & Decision Context

> Status: executed 2026-08-21. Finalized prompt as run.

## Mission

Continue development of the AI Civilization project from the completed P001 foundation.

The repository already contains:

* TypeScript monorepo
* shared contracts
* simulation engine
* persistence
* AI abstraction
* deterministic heuristic AI provider
* Three.js client
* tests
* GitHub repository
* documented architecture

P001 established the plumbing.

Now we begin building the **actual inhabitants of the civilization**.

The objective of this prompt is to give NPCs persistent internal state that can accumulate consequences over time.

The key transition is:

> NPCs should stop being entities that merely exist in the world and become entities that have changing internal state.

---

# HARD CONSTRAINT — $0 BUDGET

This project must remain **completely free to develop and run**.

The user will not spend money on:

* API credits
* subscriptions
* paid model providers
* paid cloud services
* paid databases
* paid hosting
* paid developer tools
* paid assets
* paid game-engine services

## Therefore:

**DO NOT introduce a dependency on any paid service.**

Do not assume the user has:

* OpenAI API credits
* Anthropic API credits
* Google API credits
* Groq credits
* OpenRouter credits
* paid cloud infrastructure
* paid databases
* paid AI APIs

Do not request or instruct the user to purchase anything.

Do not hard-code API keys.

Do not add billing-dependent functionality.

Do not make an external API call simply because it would be convenient.

---

# IMPORTANT AI ARCHITECTURE RULE

The project already contains a `DecisionProvider` abstraction.

Preserve that abstraction.

The simulation MUST function without any external AI API.

For this prompt:

## Do NOT make an external LLM required.

The deterministic heuristic provider should remain fully functional.

If the repository already contains a local/free provider abstraction, preserve it.

If future prompts introduce a local model or genuinely free provider, it must plug into the existing interface rather than becoming a requirement for the simulation.

The civilization should always have a non-LLM fallback.

---

# PRIMARY OBJECTIVE

Implement the foundational NPC interiority system:

```text
NPC
 │
 ├── needs
 ├── goals
 ├── memories
 ├── knowledge
 └── decision context
```

These systems must affect behavior.

Do not merely add fields to an interface and leave them unused.

We need the beginning of a causal loop:

```text
World State
    ↓
NPC observes environment
    ↓
Needs change
    ↓
Needs influence goals
    ↓
Goals influence decisions
    ↓
Decision produces action
    ↓
Action changes world/NPC state
    ↓
Result becomes memory
    ↓
Future decisions are influenced
```

---

# PART 1 — INSPECT THE EXISTING SYSTEM

Before changing anything:

* inspect P001 architecture
* inspect all NPC-related types
* inspect `DecisionProvider`
* inspect simulation engine
* inspect tick systems
* inspect event system
* inspect persistence
* inspect tests
* inspect deterministic AI implementation
* inspect shared package boundaries

Do not rewrite existing architecture unnecessarily.

Reuse existing contracts where appropriate.

If an architectural change is necessary, document why.

---

# PART 2 — NPC NEEDS

Implement a generalized NPC needs system.

Start with a small set of needs rather than attempting to simulate everything.

Recommended initial needs:

```text
Hunger
Energy
Safety
Social
Comfort
Purpose
```

The exact representation is up to you, but needs should:

* have bounded values
* change over simulation time
* be deterministic
* be serializable
* influence goals
* be testable

For example, conceptually:

```text
0   = completely satisfied
100 = extremely urgent
```

Avoid arbitrary complexity.

The system should make it possible for future prompts to add needs without rewriting the NPC architecture.

---

# PART 3 — NEED DECAY

Implement deterministic need changes over time.

For example:

```text
Every simulation tick:
    hunger increases
    energy decreases
    social need may increase
```

Do NOT hard-code arbitrary rates throughout the codebase.

Centralize configuration.

Need rates should eventually be tunable.

The system should support different NPC traits affecting needs later.

For example, future systems may allow:

* some NPCs to require more sleep
* some NPCs to become socially deprived faster
* some NPCs to tolerate hunger better

Do not implement those traits yet.

Just make the architecture capable of supporting them.

---

# PART 4 — GOALS

Introduce persistent NPC goals.

A goal should have enough information to represent something like:

```text
Goal:
    type: satisfy_need
    target: hunger
    priority: 0.87
    status: active
```

Support:

* active goals
* completed goals
* abandoned goals
* goal priority
* goal creation
* goal completion
* goal expiration where appropriate

Goals should be serializable.

Do not build an enormous planning system yet.

The goal system should be intentionally simple.

---

# PART 5 — GOAL GENERATION

Create a deterministic goal-generation system.

The NPC should be able to derive goals from internal state.

For example:

```text
Hunger becomes urgent
        ↓
Generate "find food" goal
```

or:

```text
Energy becomes urgent
        ↓
Generate "rest" goal
```

or:

```text
Social need becomes urgent
        ↓
Generate "seek social interaction" goal
```

The system should not generate an infinite number of duplicate goals.

Add deduplication.

Goal priority should be influenced by:

* need urgency
* existing goal state
* contextual relevance

Do not attempt sophisticated personality modeling yet.

---

# PART 6 — MEMORY SYSTEM

Introduce persistent NPC memories.

A memory should represent a meaningful event or observation.

Conceptually:

```text
Memory:
    id
    timestamp
    type
    summary
    importance
    relatedEntities
    location
```

Keep the implementation lightweight.

We do NOT need embeddings or a vector database.

We do NOT need an external AI service.

For now, deterministic metadata-based retrieval is enough.

The system should support:

* creating memories
* storing memories
* importance
* timestamps
* entity associations
* retrieving relevant memories

---

# PART 7 — MEMORY RETENTION

Do not allow memory storage to grow without bounds.

Implement a basic retention strategy.

For example:

* highly important memories remain longer
* low-importance memories can eventually be discarded
* storage has a configurable maximum

The exact algorithm is up to you.

It must be:

* deterministic
* explainable
* testable
* configurable

Do not overengineer this.

---

# PART 8 — KNOWLEDGE

Introduce a lightweight NPC knowledge model.

Knowledge should represent information an NPC believes it knows.

Examples:

```text
"Bakery is located at X"
"Marcus owns the bakery"
"Food can be purchased at the market"
```

For this prompt, knowledge can be simple structured facts.

Do NOT build semantic embeddings.

Do NOT introduce a vector database.

Do NOT add a paid retrieval service.

The architecture should eventually allow richer knowledge systems.

---

# PART 9 — PERCEPTION / DECISION CONTEXT

Create a clean concept for the information available to an NPC when making a decision.

Conceptually:

```text
DecisionContext
    ↓
NPC state
Needs
Goals
Relevant memories
Relevant knowledge
Nearby entities
Nearby locations
Recent events
Current time
```

The context should be **bounded**.

Do not pass the entire world into an NPC's decision system.

This is important for future AI integration.

---

# PART 10 — DECISION PROVIDER

Integrate the new systems with the existing `DecisionProvider`.

The provider should receive enough information to make a meaningful decision.

Conceptually:

```text
DecisionProvider.decide(context)
        ↓
Decision
        ↓
Action
```

The existing deterministic provider must continue working.

It should now consider:

* urgent needs
* active goals
* nearby relevant entities
* basic context

Example:

```text
NPC is hungry
+
Food source is nearby
+
No higher-priority safety issue
        ↓
Choose food-seeking action
```

Do not add LLM calls.

---

# PART 11 — ACTION / CONSEQUENCE

Connect decisions to actual state changes where the current architecture allows it.

At minimum, demonstrate a simple consequence loop.

Example:

```text
Hunger rises
      ↓
NPC creates food goal
      ↓
Decision chooses food
      ↓
NPC performs food-related action
      ↓
Hunger decreases
      ↓
NPC records relevant event/memory
```

This does not need a sophisticated inventory or economy yet.

A simple deterministic mechanism is sufficient.

The important thing is proving:

> **Internal state can cause behavior, and behavior can change internal state.**

---

# PART 12 — NPC PERSONALITY PREPARATION

Do NOT implement a giant personality system yet.

However, design the architecture so personality can later influence:

* need decay
* goal priorities
* decision preferences
* social behavior
* risk tolerance

If appropriate, introduce a minimal trait representation.

Examples:

```text
riskTolerance
socialPreference
workPreference
```

But only add traits that are immediately useful.

Do not create 50 personality dimensions with no behavior attached to them.

---

# PART 13 — EVENTS & MEMORY

Integrate with the existing event system.

Meaningful NPC actions should produce events.

For example:

```text
NPC became hungry
NPC generated goal
NPC chose action
NPC completed action
NPC satisfied need
```

Not every internal state update needs to become a global world event.

Avoid flooding the event log.

Distinguish between:

### Internal state changes

and:

### Meaningful simulation events

Only the latter should generally enter the global event history.

---

# PART 14 — PERSISTENCE

Update persistence so NPC interiority survives a save/load cycle.

After loading a world:

* needs must remain
* goals must remain
* memories must remain
* knowledge must remain
* relevant decision state must remain

Add tests proving this.

---

# PART 15 — DETERMINISM

Preserve the project's deterministic simulation properties.

Given the same:

* initial world state
* random seed
* simulation configuration
* decisions

the simulation should produce the same result.

Do not introduce uncontrolled randomness.

Use the project's existing RNG abstraction.

If any new randomness is necessary, route it through the existing deterministic RNG.

---

# PART 16 — PERFORMANCE

This project eventually needs to support large populations.

Do not prematurely optimize.

But avoid obviously dangerous designs.

Do NOT:

* scan every memory for every NPC every tick
* duplicate the entire world state unnecessarily
* perform expensive operations every tick without need
* create unbounded arrays
* create unnecessary objects in hot loops

Use bounded data structures where appropriate.

---

# PART 17 — TESTING

Add comprehensive tests for:

### Needs

* initialization
* decay
* bounds
* deterministic behavior

### Goals

* generation
* prioritization
* deduplication
* completion

### Memories

* creation
* retrieval
* importance
* retention
* persistence

### Knowledge

* adding facts
* retrieving facts
* persistence

### Decision context

* relevant state included
* irrelevant world state excluded
* bounded context

### Decisions

* deterministic provider reacts to urgent needs

### Integration

Test a complete loop:

```text
NPC
 ↓
Need increases
 ↓
Goal generated
 ↓
Decision selected
 ↓
Action occurs
 ↓
Need changes
 ↓
Memory/event recorded
```

### Determinism

Run equivalent simulations and verify matching results.

### Save/load

Save an NPC with:

* non-default needs
* active goal
* memories
* knowledge

Load it.

Verify that state is equivalent.

---

# PART 18 — THREE.JS CLIENT

Do NOT spend significant time on graphics in this prompt.

Only make client changes necessary to expose the new NPC state for debugging.

If practical, add a simple debug representation showing:

* NPC identity
* needs
* current goal
* current action

This can be basic.

The purpose is development visibility, not polish.

---

# PART 19 — DOCUMENTATION

Update:

`ARCHITECTURE.md`

Document:

* NPC state architecture
* needs
* goals
* memories
* knowledge
* decision context
* decision provider flow
* deterministic fallback

Create an ADR if a significant architectural decision was made.

Update `README.md` if user-facing behavior changed.

Update `DEVELOPMENT.md` if development rules changed.

Archive this prompt at:

`prompts/002-npc-interiority.md`

---

# PART 20 — ZERO-COST VERIFICATION

Before completing this prompt, inspect dependencies.

Confirm that P002 did not introduce:

* paid APIs
* required API keys
* paid services
* paid packages
* billing requirements

The project must remain runnable with the existing free/local foundation.

If a package is unnecessary, do not add it.

---

# PART 21 — GIT

Before committing:

* inspect all changes
* inspect dependency changes
* inspect staged files
* verify no secrets
* run tests
* run typechecks
* run builds
* verify the simulation still runs

Create a meaningful commit:

`feat: add npc interiority system`

Push to the existing GitHub repository.

Do not create another repository.

---

# COMPLETION CHECKLIST

Do not consider P002 complete until:

* [ ] Existing architecture inspected
* [ ] No paid dependencies introduced
* [ ] No required external AI APIs introduced
* [ ] NPC needs implemented
* [ ] Need decay implemented
* [ ] Goals implemented
* [ ] Goal generation implemented
* [ ] Goal deduplication implemented
* [ ] Memory system implemented
* [ ] Memory retention implemented
* [ ] Knowledge system implemented
* [ ] Decision context implemented
* [ ] Existing `DecisionProvider` integrated
* [ ] Deterministic provider uses new NPC state
* [ ] Basic action/consequence loop works
* [ ] Events integrated appropriately
* [ ] NPC state persists
* [ ] Determinism preserved
* [ ] Tests added
* [ ] All tests pass
* [ ] Typechecks pass
* [ ] Build passes
* [ ] Documentation updated
* [ ] P002 archived in `/prompts`
* [ ] No secrets committed
* [ ] Git commit created
* [ ] Changes pushed to GitHub
* [ ] Git working tree is clean

---

# FINAL REPORT

When finished, report:

## 1. NPC Systems

What was implemented.

## 2. Architecture

What interfaces/modules changed.

## 3. AI

Confirm whether any external AI API was introduced.

## 4. Cost

Confirm that the project remains runnable without paid services.

## 5. Persistence

Explain what NPC state survives save/load.

## 6. Tests

Report exact test results.

## 7. Verification

Report typecheck/build/demo results.

## 8. GitHub

Report commit hash and push status.

## 9. Issues

List unresolved issues, if any.

## 10. P003 Recommendation

Recommend the single highest-leverage next objective.

Do NOT begin P003 automatically.

**P002 ends here.**
