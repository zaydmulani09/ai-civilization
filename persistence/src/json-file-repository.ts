import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { WorldSnapshot, WorldId } from "@ai-civ/shared";
import type { WorldRepository } from "@ai-civ/simulation";

/**
 * Filesystem-backed world repository. Each world is one pretty-printed JSON
 * file: `<root>/<worldId>.json`. Writes are atomic (tmp file + rename) so a
 * crash mid-save never corrupts an existing save.
 *
 * Good enough for the five-day prototype; the interface allows swapping in
 * SQLite or a server later without touching simulation code.
 */
export class JsonFileWorldRepository implements WorldRepository {
  private readonly root: string;

  constructor(root = ".data/worlds") {
    this.root = root;
  }

  async save(snapshot: WorldSnapshot): Promise<void> {
    const file = this.fileFor(snapshot.id);
    await mkdir(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    await writeFile(tmp, JSON.stringify(snapshot, null, 2), "utf8");
    await rename(tmp, file);
  }

  async load(id: WorldId): Promise<WorldSnapshot | null> {
    try {
      const raw = await readFile(this.fileFor(id), "utf8");
      return JSON.parse(raw) as WorldSnapshot;
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  }

  /** Lists all world ids currently persisted. Useful for "continue world" UIs. */
  async listIds(): Promise<WorldId[]> {
    try {
      const files = await readdir(this.root);
      return files.filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
    } catch (error) {
      if (isNotFoundError(error)) return [];
      throw error;
    }
  }

  private fileFor(id: WorldId): string {
    // Defensive: ids come from snapshots; refuse path separators outright.
    if (id.includes("/") || id.includes("\\") || id.includes("..")) {
      throw new Error(`Invalid world id: ${id}`);
    }
    return join(this.root, `${id}.json`);
  }
}

function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "ENOENT"
  );
}
