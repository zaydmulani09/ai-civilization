/**
 * Headless demo: the civilization runs with zero rendering.
 *
 * Creates a world, fast-forwards ten simulated days, saves it, loads it,
 * and verifies that the loaded world continues identically to the original.
 * Run with: npm run demo
 */
import { dayOf, hourOfDay } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { JsonFileWorldRepository } from "@ai-civ/persistence";
import { SimulationEngine, periodOf } from "@ai-civ/simulation";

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

engine.spawnResourceNode({ name: "Berry Grove", position: { x: 6, y: 0, z: -4 }, amountRemaining: 200 });
engine.spawnResourceNode({ name: "Old Orchard", position: { x: -12, y: 0, z: 9 }, amountRemaining: 160 });
engine.spawnLocation({ name: "Hearth Camp", position: { x: 0, y: 0, z: 2 }, amenities: ["rest"] });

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
const npcs = Object.values(world.entities).filter((e) => e.kind === "npc");
console.log(
  [
    "",
    `World        : ${world.name} (${world.id})`,
    `Time         : day ${dayOf(world.time.tick, TICKS_PER_DAY)}, hour ${hourOfDay(Math.max(world.time.tick, 1), TICKS_PER_DAY)} (${periodOf(world.time.tick, TICKS_PER_DAY)})`,
    `Population   : ${npcs.length}`,
    `Events       : ${world.totalEventsEmitted} total`,
    `Performance  : ${DAYS_TO_SIMULATE * TICKS_PER_DAY} ticks in ${elapsedMs}ms`,
    "",
    "Resources:",
    ...Object.values(world.entities)
      .filter((e) => e.kind === "resource-node")
      .map((n) => (n.kind === "resource-node" ? `  ${n.name.padEnd(14)} ${Math.round(n.amountRemaining)}/${n.capacity ?? "?"} ${n.resourceType}` : "")),
    "",
    "Inhabitants:",
    ...npcs.map((n) => {
      if (n.kind !== "npc") return "";
      const goal = n.goals.find((g) => g.status === "active");
      return (
        `  ${n.name.padEnd(6)} hunger ${String(Math.round(n.needs.hunger)).padStart(3)}` +
        ` tiredness ${String(Math.round(n.needs.energy)).padStart(3)}` +
        ` memories ${n.memories.length}` +
        ` knowledge ${n.knowledge.length}` +
        ` goals ${n.goals.filter((g) => g.status === "completed").length} done` +
        `${goal ? ` | now: ${goal.type === "explore" ? "explore" : `satisfy ${goal.target}`}` : ""}`
      );
    }),
    "",
    "Recent events:",
    ...engine
      .getRecentEvents(6)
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
