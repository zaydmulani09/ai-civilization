# P001 — Project Bootstrap, GitHub Repository & Constitution

> Status: executed 2026-08-21. This is the finalized prompt as run; see the
> repository itself for the result.

## Mission

You are the first engineering agent working on a large, multi-day project.

We are building a **persistent 3D AI civilization simulator**.

The final experience should be a real-time 3D world inhabited by autonomous simulated people whose lives, relationships, jobs, businesses, organizations, resources, and decisions evolve over time.

The defining experience is:

> **Leave the world alone. Come back later. Something happened.**

This is NOT simply a chatbot with 3D characters.

The core product is a **civilization simulation**, with the 3D client acting as the player's window into that simulation.

This is **Prompt 001 of a planned sequence of roughly 130 development prompts**.

Your job in this prompt is NOT to build the entire project.

Your job is to establish an exceptionally solid foundation that all future prompts can build upon.

---

# PART 1 — INSPECT THE ENVIRONMENT

Before creating or modifying anything, inspect the environment thoroughly.

Determine:

* operating system
* available runtimes
* available SDKs
* installed programming languages
* installed package managers
* available game/3D development tooling
* Git installation/configuration
* GitHub CLI availability
* GitHub authentication status
* existing repository state
* existing files
* existing environment variables

**Never print, expose, copy, or commit secrets, API keys, tokens, passwords, or credentials.**

If credentials are available through the environment, use them only through the appropriate authenticated tooling.

Do not ask the user to paste credentials into the terminal or repository.

---

# PART 2 — CREATE THE GITHUB REPOSITORY

If a GitHub repository for this project does not already exist, create one.

Choose an appropriate project name.

Preferred name:

`ai-civilization`

If that name is unavailable, choose a similarly clear name such as:

`emergent-civilization`

or:

`living-world`

Before creating the repository:

* verify whether an appropriate repository already exists
* do NOT accidentally overwrite an unrelated repository
* do NOT delete existing repositories
* do NOT create duplicate repositories unnecessarily

The repository should be:

* GitHub-hosted
* initialized properly
* suitable for open-source development unless the authenticated account requires otherwise
* equipped with a useful README
* connected to the local project

If GitHub CLI is available and authenticated, prefer it for repository creation.

If an authenticated GitHub integration is available through the environment, use the appropriate integration.

Do not ask the user for their GitHub password or personal access token.

---

# PART 3 — INITIALIZE THE LOCAL PROJECT

Create the local project in the repository.

Before writing substantial code, choose the technology stack based on:

1. available tooling
2. suitability for real-time 3D
3. development speed
4. AI-agent friendliness
5. cross-platform compatibility
6. maintainability
7. ability to separate rendering from simulation
8. ability to run the simulation headlessly

Do NOT choose technologies simply because they are trendy.

Document why the chosen stack is appropriate for this project and its five-day development constraint.

---

# PART 4 — CORE ARCHITECTURAL PRINCIPLE

The most important architectural rule is:

# Simulation ≠ Rendering

The civilization simulation must be capable of existing independently from the 3D client.

Conceptually:

```text
                    ┌──────────────────┐
                    │   3D CLIENT      │
                    │                  │
                    │ Rendering        │
                    │ Camera           │
                    │ Input            │
                    │ UI               │
                    └────────┬─────────┘
                             │
                      Simulation API
                             │
                             ▼
                    ┌──────────────────┐
                    │ SIMULATION CORE  │
                    │                  │
                    │ World            │
                    │ Time             │
                    │ Entities         │
                    │ Events           │
                    │ Systems          │
                    └────────┬─────────┘
                             │
                ┌────────────┼────────────┐
                ▼            ▼            ▼
           Persistence      AI         Analytics
```

The simulation should eventually support:

* headless execution
* accelerated time
* persistence
* replay
* benchmarking
* large populations
* automated testing

The 3D client should visualize the state rather than own the state.

---

# PART 5 — AI ARCHITECTURAL PRINCIPLE

Do NOT make an LLM call for every NPC every frame.

That would be fundamentally inefficient and would prevent meaningful scaling.

Use a layered architecture:

```text
Fast deterministic simulation
          ↓
NPC state
          ↓
Needs / goals / environment
          ↓
Decision trigger
          ↓
AI reasoning when appropriate
          ↓
Plan / decision
          ↓
Deterministic action execution
          ↓
World state change
          ↓
Event / memory
```

The civilization must continue operating even if an AI provider is temporarily unavailable.

The AI system must therefore be:

* modular
* provider-independent
* replaceable
* observable
* testable
* failure-tolerant

---

# PART 6 — CREATE THE PROJECT CONSTITUTION

Create:

`PROJECT_CONSTITUTION.md`

It must define:

## Vision

What this project is.

## Core experience

What makes the experience unique.

## Design principles

At minimum:

* emergence over scripting
* simulation over presentation
* persistence
* modularity
* testability
* observability
* performance
* AI as a reasoning layer
* deterministic systems where practical
* replaceable AI providers

## Non-goals

Explicitly define what we are NOT trying to accomplish during the five-day sprint.

Examples:

* AAA graphics
* MMO-scale networking
* perfect human simulation
* fully realistic physics
* production-scale infrastructure
* every possible civilization system

## Five-day definition of success

Define what would make the project an undeniable successful prototype.

---

# PART 7 — CREATE THE ARCHITECTURE DOCUMENT

Create:

`ARCHITECTURE.md`

Document:

* system architecture
* module boundaries
* dependency direction
* simulation loop
* AI integration
* persistence
* event system
* client/simulation communication
* testing strategy
* future scalability strategy

Include Mermaid diagrams where useful.

At minimum document:

```text
3D Client
    ↓
Simulation Interface
    ↓
Simulation Core
    ↓
World State
    ↓
Persistence
```

and:

```text
NPC
 ↓
State
 ↓
Needs
 ↓
Goals
 ↓
Decision
 ↓
Action
 ↓
World Change
 ↓
Memory/Event
```

---

# PART 8 — CREATE THE DEVELOPMENT GUIDE

Create:

`DEVELOPMENT.md`

This document establishes rules for every future coding agent.

Include:

### Before modifying code

* inspect existing architecture
* understand dependencies
* search for existing implementations
* avoid unnecessary rewrites

### During implementation

* maintain module boundaries
* avoid duplicated functionality
* prefer explicit interfaces
* write tests for meaningful behavior
* avoid premature optimization
* avoid unnecessary dependencies

### Before completion

* run tests
* run build/type checks
* inspect changed files
* fix regressions
* update documentation when architecture changes
* commit meaningful changes

---

# PART 9 — CREATE THE REPOSITORY STRUCTURE

Create a clean structure appropriate to the chosen stack.

Conceptually:

```text
/
├── client/
├── simulation/
├── ai/
├── persistence/
├── shared/
├── tests/
├── docs/
├── scripts/
├── prompts/
│
├── README.md
├── PROJECT_CONSTITUTION.md
├── ARCHITECTURE.md
└── DEVELOPMENT.md
```

Adapt this structure intelligently to the actual technology stack.

Do not create meaningless empty folders.

Every directory should have a clear purpose.

---

# PART 10 — CREATE FOUNDATIONAL TYPES

Create initial interfaces/types/contracts for:

* World
* Entity
* NPC
* Location
* Resource
* Item
* Event
* SimulationTime
* Organization

These should be **foundational contracts**, not complete implementations.

Do not prematurely implement the economy, social system, political system, or advanced AI.

---

# PART 11 — CREATE THE MINIMAL SIMULATION

Create a tiny but functional simulation core.

It must support conceptually:

```text
createWorld()
loadWorld()
saveWorld()
advanceSimulation()
getWorldState()
getEntity()
getRecentEvents()
```

The exact APIs are determined by the selected architecture.

The minimum working flow should be:

```text
Create world
    ↓
World has time
    ↓
Create entity
    ↓
Advance simulation
    ↓
Generate event
    ↓
Inspect state
    ↓
Save
    ↓
Load
    ↓
Verify state
```

This is a foundation only.

Do not build advanced civilization mechanics yet.

---

# PART 12 — CREATE TEST INFRASTRUCTURE

Establish the project's testing system.

At minimum, test:

* world creation
* time advancement
* entity creation
* event creation
* save/load round trip
* basic deterministic behavior where appropriate

The test suite must actually execute successfully.

Document the test command in the README.

---

# PART 13 — CREATE THE INITIAL README

Create:

`README.md`

It should explain:

* project name
* project vision
* current status
* technology stack
* architecture overview
* local setup
* running the project
* running tests
* project structure
* development status

Do not claim that unfinished systems exist.

Clearly distinguish:

**Implemented**

from:

**Planned**

---

# PART 14 — CREATE THE PROMPT SYSTEM

Create:

`prompts/README.md`

Explain that this project is being developed through a sequence of structured engineering prompts.

Create:

`prompts/001-project-bootstrap.md`

Copy the finalized version of this prompt into that file so the repository contains its own development history.

Future prompts will eventually be stored here as:

```text
prompts/
├── 001-project-bootstrap.md
├── 002-architecture-deepening.md
├── 003-world-foundation.md
├── ...
└── 130-final-run.md
```

Do NOT create fake future prompts yet.

---

# PART 15 — GIT

Once the foundation is functional:

1. initialize Git if necessary
2. create an appropriate `.gitignore`
3. inspect staged files
4. ensure no secrets are included
5. create the initial commit

Use a meaningful commit message such as:

`feat: establish project foundation`

---

# PART 16 — PUSH TO GITHUB

Push the initial project to the GitHub repository created earlier.

Verify:

* remote is correct
* branch is correct
* push succeeds
* repository contains the expected files
* no credentials or secrets were committed

If GitHub authentication is unavailable, do NOT fabricate success.

Instead, report exactly what prevents the push.

---

# PART 17 — DO NOT BUILD THESE YET

Do NOT implement:

* advanced NPC AI
* LLM memory
* economy
* jobs
* businesses
* politics
* relationships
* procedural cities
* advanced terrain
* advanced animations
* large populations
* complex UI
* multiplayer
* autonomous self-improvement

Those belong to later prompts.

P001 is about establishing the foundation that allows those systems to be built safely.

---

# PART 18 — QUALITY BAR

Do not rush simply because this is the first prompt.

The repository should feel like the beginning of a serious software project, not an AI-generated demo dumped into GitHub.

Prioritize:

* clean architecture
* clear boundaries
* understandable code
* reproducibility
* documentation
* tests
* maintainability

Do not generate huge amounts of unnecessary code.

---

# COMPLETION CHECKLIST

Do not consider P001 complete until:

* [ ] Environment inspected
* [ ] Existing repositories checked
* [ ] Appropriate GitHub repository created or safely reused
* [ ] Local project initialized
* [ ] Technology stack selected
* [ ] GitHub remote configured
* [ ] `PROJECT_CONSTITUTION.md` created
* [ ] `ARCHITECTURE.md` created
* [ ] `DEVELOPMENT.md` created
* [ ] `README.md` created
* [ ] Prompt system established
* [ ] Foundational types/interfaces created
* [ ] Minimal simulation works
* [ ] Persistence works
* [ ] Initial tests exist
* [ ] Tests pass
* [ ] Build/type checks pass where applicable
* [ ] `.gitignore` exists
* [ ] No secrets are committed
* [ ] Initial Git commit created
* [ ] Initial commit successfully pushed to GitHub
* [ ] GitHub repository verified

---

# FINAL REPORT

When finished, report ONLY the following categories:

1. **Repository**

   * GitHub repository name
   * repository URL
   * branch

2. **Technology**

   * selected stack
   * why it was selected

3. **Architecture**

   * major systems
   * boundaries established

4. **Foundation**

   * files created
   * functionality implemented

5. **Verification**

   * tests
   * build/type checks
   * Git status

6. **GitHub**

   * commit hash
   * push status

7. **Issues**

   * anything unresolved

8. **P002 Recommendation**

   * the single most important next engineering objective

Do NOT begin P002 automatically.

**P001 ends here.**
