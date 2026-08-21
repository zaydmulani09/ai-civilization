/**
 * Headless demo: the civilization runs with zero rendering.
 *
 * Creates a world, fast-forwards ten simulated days, saves it, loads it,
 * and verifies that the loaded world continues identically to the original.
 * Run with: npm run demo
 */
import { dayOf } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { JsonFileWorldRepository } from "@ai-civ/persistence";
import { SimulationEngine } from "@ai-civ/simulation";

const TICKS_PER_DAY = 24;
const DAYS_TO_SIMULATE = 10;

const repository = new JsonFileWorldRepository(".data/worlds");

console.log("Creating world…");
const engine = SimulationEngine.createWorld({
  name: "Aurelia",
  seed: 42,
  ticksPerDay: TICKS_PER_DAY,
  decisionProvider: new DeterministicDecisionProvider(),
});

for (const [name, x, z] of [
  ["Mira", 4, -2],
  ["Odo", -6, 3],
  ["Sef", 1, 7],
  ["Talia", -3, -8],
  ["Bren", 9, 5],
] as const) {
  engine.spawnNpc({ name, position: { x, y: 0, z }, ageYears: 20 });
}

console.log(`Fast-forwarding ${DAYS_TO_SIMULATE} days (${DAYS_TO_SIMULATE * TICKS_PER_DAY} ticks)…`);
const startedAt = Date.now();
engine.advance(DAYS_TO_SIMULATE * TICKS_PER_DAY);
const elapsedMs = Date.now() - startedAt;

const world = engine.getWorldState();
console.log(
  [
    "",
    `World        : ${world.name} (${world.id})`,
    `Time         : day ${dayOf(world.time.tick, TICKS_PER_DAY)} (tick ${world.time.tick})`,
    `Population   : ${Object.values(world.entities).filter((e) => e.kind === "npc").length}`,
    `Events       : ${world.totalEventsEmitted} total`,
    `Performance  : ${DAYS_TO_SIMULATE * TICKS_PER_DAY} ticks in ${elapsedMs}ms`,
    "",
    "Recent events:",
    ...engine
      .getRecentEvents(5)
      .map((e) => `  [day ${dayOf(e.tick, TICKS_PER_DAY)}] ${e.description}`),
  ].join("\n"),
);

console.log("\nSaving world…");
await engine.saveTo(repository);

console.log("Loading world into a fresh engine…");
const reloaded = await SimulationEngine.loadFrom(repository, engine.id, {
  decisionProvider: new DeterministicDecisionProvider(),
});
if (!reloaded) throw new Error("Save/load round trip failed: world not found");

console.log("Advancing both worlds one more day in lockstep…");
engine.advance(TICKS_PER_DAY);
reloaded.advance(TICKS_PER_DAY);

const identical =
  JSON.stringify(engine.exportSnapshot()) === JSON.stringify(reloaded.exportSnapshot());
console.log(
  identical
    ? "Determinism verified: loaded world matches original exactly.\n"
    : "FAILURE: loaded world diverged from original.\n",
);
process.exitCode = identical ? 0 : 1;
