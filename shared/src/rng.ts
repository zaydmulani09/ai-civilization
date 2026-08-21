/**
 * Small deterministic PRNG (mulberry32). The world must be reproducible:
 * the same seed + the same sequence of advances => the same world.
 *
 * The RNG is a plain mutable state object so it can be serialized into a
 * world snapshot and restored exactly, keeping save/load deterministic.
 */
export interface RngState {
  /** Internal 32-bit state. Serialize this number to resume the stream. */
  s: number;
}

export interface Rng {
  next(): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
}

export function createRngState(seed: number): RngState {
  return { s: seed >>> 0 };
}

export function createRng(state: RngState): Rng {
  return {
    next(): number {
      state.s = (state.s + 0x6d2b79f5) >>> 0;
      let t = state.s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(minInclusive: number, maxInclusive: number): number {
      const span = Math.floor(maxInclusive) - Math.floor(minInclusive) + 1;
      return Math.floor(minInclusive) + Math.floor(this.next() * span);
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error("rng.pick called with an empty list");
      const index = this.int(0, items.length - 1);
      return items[index] as T;
    },
  };
}

/** FNV-1a 32-bit hash — used to derive stable ids from names/seeds. */
export function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
