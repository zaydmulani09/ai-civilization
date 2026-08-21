import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EventTypes, dayOf } from "@ai-civ/shared";
import { DeterministicDecisionProvider } from "@ai-civ/ai";
import { JsonFileWorldRepository } from "@ai-civ/persistence";
import { SimulationEngine } from "@ai-civ/simulation";

/**
 * P001 acceptance flow (see ARCHITECTURE.md):
 *
 *   Create world -> world has time -> create entity -> advance simulation
 *   -> events generated -> inspect state -> save -> load -> verify state.
 */
describe("simulation lifecycle", () => {
  it("survives the full create/advance/save/load loop", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ai-civ-lifecycle-"));
    const repo = new JsonFileWorldRepository(dir);

    // 1. Create world. 2. World has time.
    const engine = SimulationEngine.createWorld({
      name: "Lifecycle",
      seed: 2026,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    expect(engine.getWorldState().time.tick).toBe(0);

    // 3. Create entities.
    const npc = engine.spawnNpc({ name: "Mira", position: { x: 0, y: 0, z: 0 }, ageYears: 26 });
    expect(engine.getEntity(npc.id)).toBeDefined();

    // 4. Advance simulation across two day boundaries.
    engine.advance(49);
    const before = engine.exportSnapshot();
    expect(before.time.tick).toBe(49);
    expect(dayOf(before.time.tick, before.time.ticksPerDay)).toBe(3);

    // 5. Events were generated.
    expect(before.totalEventsEmitted).toBeGreaterThan(2);
    const eventTypes = new Set(engine.getRecentEvents(50).map((e) => e.type));
    expect(eventTypes.has(EventTypes.DayBegan)).toBe(true);

    // 6. Inspect state.
    const mira = engine.getEntity(npc.id);
    if (mira?.kind !== "npc") throw new Error("npc lookup returned wrong kind");
    expect(mira.createdAtTick).toBe(0);
    expect(Number.isFinite(mira.position.x)).toBe(true);

    // 7. Save. 8. Load. 9. Verify state.
    await engine.saveTo(repo);
    const reloaded = await SimulationEngine.loadFrom(repo, engine.id, {
      decisionProvider: new DeterministicDecisionProvider(),
    });
    expect(reloaded).not.toBeNull();
    expect(JSON.stringify(reloaded?.exportSnapshot())).toBe(JSON.stringify(before));

    // 10. The loaded world continues deterministically from where it left off.
    engine.advance(24);
    reloaded?.advance(24);
    expect(JSON.stringify(reloaded?.exportSnapshot())).toBe(
      JSON.stringify(engine.exportSnapshot()),
    );
    expect(dayOf(engine.getWorldState().time.tick, 24)).toBe(4);
  });

  it("runs a large tick count headlessly in reasonable time", () => {
    const engine = SimulationEngine.createWorld({
      name: "Benchmark",
      seed: 1,
      ticksPerDay: 24,
      decisionProvider: new DeterministicDecisionProvider(),
    });
    for (let i = 0; i < 20; i++) {
      engine.spawnNpc({
        name: `Villager ${i}`,
        position: { x: (i % 10) - 5, y: 0, z: Math.floor(i / 10) - 5 },
      });
    }
    const start = Date.now();
    engine.advance(30 * 24); // one simulated month
    const ms = Date.now() - start;
    expect(engine.getWorldState().time.tick).toBe(720);
    // Generous ceiling: this is a smoke benchmark, not a strict SLA.
    expect(ms).toBeLessThan(5000);
  });
});
