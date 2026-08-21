import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { JsonFileWorldRepository } from "@ai-civ/persistence";
import { SimulationEngine } from "@ai-civ/simulation";

async function tempRepo(): Promise<{ repo: JsonFileWorldRepository; dir: string }> {
  const dir = await mkdtemp(join(tmpdir(), "ai-civ-test-"));
  return { repo: new JsonFileWorldRepository(dir), dir };
}

describe("JsonFileWorldRepository", () => {
  it("returns null for unknown worlds instead of throwing", async () => {
    const { repo } = await tempRepo();
    expect(await repo.load("world-missing")).toBeNull();
  });

  it("lists persisted world ids", async () => {
    const { repo } = await tempRepo();
    const engine = SimulationEngine.createWorld({ name: "Aurelia", seed: 5 });
    await engine.saveTo(repo);
    expect(await repo.listIds()).toEqual([engine.id]);
  });

  it("round-trips a snapshot losslessly", async () => {
    const { repo } = await tempRepo();
    const engine = SimulationEngine.createWorld({
      name: "Aurelia",
      seed: 5,
      decisionProvider: undefined,
    });
    engine.spawnNpc({ name: "Mira", position: { x: 2, y: 0, z: 3 }, ageYears: 28 });
    engine.advance(30);
    await engine.saveTo(repo);

    const loaded = await SimulationEngine.loadFrom(repo, engine.id);
    expect(loaded).not.toBeNull();
    expect(JSON.stringify(loaded?.exportSnapshot())).toBe(
      JSON.stringify(engine.exportSnapshot()),
    );
  });

  it("writes valid JSON files with a schema version", async () => {
    const { repo, dir } = await tempRepo();
    const engine = SimulationEngine.createWorld({ name: "Aurelia", seed: 6 });
    await engine.saveTo(repo);
    const raw = JSON.parse(await readFile(join(dir, `${engine.id}.json`), "utf8")) as {
      schemaVersion: number;
    };
    expect(raw.schemaVersion).toBe(2);
  });

  it("refuses path traversal in ids", async () => {
    const { repo } = await tempRepo();
    const evil = {
      schemaVersion: 2 as const,
      id: "../../evil",
      name: "evil",
      seed: 0,
      boundsRadius: 48,
      time: { tick: 0, ticksPerDay: 24 },
      entities: {},
      eventLog: [],
      totalEventsEmitted: 0,
      entityCounter: 0,
      rngState: { s: 0 },
    };
    await expect(repo.save(evil)).rejects.toThrow(/Invalid world id/);
  });
});
