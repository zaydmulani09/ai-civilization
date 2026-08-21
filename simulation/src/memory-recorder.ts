import type { EntityId, Memory, NpcEntity } from "@ai-civ/shared";

/**
 * Memory recording + retention.
 *
 * Retention policy (deterministic, explainable):
 *   - "Vivid" memories (importance >= vividImportance) are never pruned by
 *     the cap — formative events persist.
 *   - When over capacity, ordinary memories are forgotten oldest-first;
 *     recent experience is preserved.
 *
 * Survivors keep their original insertion order so iteration remains
 * deterministic across save/load cycles.
 */

export interface RetentionConfig {
  maxMemories: number;
  vividImportance: number;
}

export function recordMemory(
  npc: NpcEntity,
  memory: Omit<Memory, "id">,
  retention?: RetentionConfig,
): Memory {
  npc.memoryCounter += 1;
  const entry: Memory = { ...memory, id: `m-${npc.memoryCounter}` };
  npc.memories.push(entry);
  if (retention) applyRetention(npc.memories, retention);
  return entry;
}

/**
 * Applies the retention policy in place. Returns the number forgotten.
 *
 * Policy: vivid memories (importance >= threshold) always survive; among
 * ordinary memories, the most RECENT are kept and the oldest are discarded
 * first (they have had their chance to matter). Survivors keep insertion
 * order so iteration stays deterministic across save/load.
 */
export function applyRetention(memories: Memory[], cfg: RetentionConfig): number {
  if (memories.length <= cfg.maxMemories) return 0;

  const vivid = memories.filter((m) => m.importance >= cfg.vividImportance);
  const ordinary = memories.filter((m) => m.importance < cfg.vividImportance);

  const keepCount = Math.max(0, cfg.maxMemories - vivid.length);
  // Newest first, then least important first among equal ages.
  ordinary.sort((a, b) => b.tick - a.tick || a.importance - b.importance);
  const keptOrdinary = ordinary.slice(0, keepCount);

  const keptIds = new Set([...vivid, ...keptOrdinary].map((m) => m.id));
  const keptOrder = new Map(memories.map((m, index) => [m.id, index] as const));
  let removed = 0;
  for (let i = memories.length - 1; i >= 0; i--) {
    const candidate = memories[i];
    if (!candidate || !keptIds.has(candidate.id)) {
      memories.splice(i, 1);
      removed++;
    }
  }
  // Restore original insertion order among survivors.
  memories.sort(
    (a, b) => (keptOrder.get(a.id) ?? 0) - (keptOrder.get(b.id) ?? 0),
  );
  return removed;
}

/**
 * Deterministic relevance ranking used to fill the decision context:
 * score = importance * 0.6 + recency * 0.4, where recency decays linearly
 * over `recencyWindowTicks`. Bounded by callers via slice().
 */
export function rankMemoriesByRelevance(
  memories: readonly Memory[],
  currentTick: number,
  recencyWindowTicks = 240,
): Memory[] {
  return [...memories]
    .sort((a, b) => memoryScore(b, currentTick, recencyWindowTicks) - memoryScore(a, currentTick, recencyWindowTicks));
}

function memoryScore(m: Memory, currentTick: number, windowTicks: number): number {
  const age = Math.max(0, currentTick - m.tick);
  const recency = Math.max(0, 1 - age / windowTicks);
  return m.importance * 0.6 + recency * 0.4;
}

/** Memories of a given type involving an entity, most relevant first. */
export function recallMemoriesAbout(
  npc: Readonly<NpcEntity>,
  type: string | undefined,
  aboutEntityId: EntityId | undefined,
  currentTick: number,
): Memory[] {
  return rankMemoriesByRelevance(
    npc.memories.filter(
      (m) =>
        (type === undefined || m.type === type) &&
        (aboutEntityId === undefined || m.relatedEntityIds.includes(aboutEntityId)),
    ),
    currentTick,
  );
}
