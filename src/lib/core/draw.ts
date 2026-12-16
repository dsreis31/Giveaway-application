import { randomInt } from "node:crypto";

/**
 * Winner selection.
 *
 * Algorithm: partial Fisher–Yates shuffle driven by Node's `crypto.randomInt`
 * (a CSPRNG with rejection sampling, so no modulo bias). Each step picks
 * uniformly among the participants not yet picked, which means:
 *  - every eligible participant has exactly one entry and the same chance;
 *  - nobody can be picked twice (picked entries are swapped out of the pool);
 *  - backups are drawn by continuing the same shuffle after the winners.
 *
 * The pool must be the frozen snapshot, sorted by participant key, so the
 * input order is deterministic and recorded.
 */
export const ALGORITHM_VERSION = "dsgm-draw/1 (partial Fisher-Yates, node:crypto.randomInt)";

/** `rng(min, max)` returns an integer in [min, max). Injected only by tests. */
export type RandomIntFn = (min: number, max: number) => number;

export interface DrawSelection {
  winners: string[];
  backups: string[];
}

export class DrawError extends Error {}

export function selectWinners(
  pool: readonly string[],
  winnerCount: number,
  backupCount: number,
  rng: RandomIntFn = randomInt,
): DrawSelection {
  if (new Set(pool).size !== pool.length) throw new DrawError("Participant pool contains duplicates");
  if (!Number.isInteger(winnerCount) || winnerCount < 1) throw new DrawError("At least one winner is required");
  if (!Number.isInteger(backupCount) || backupCount < 0) throw new DrawError("Backup count must be 0 or more");
  if (pool.length < winnerCount)
    throw new DrawError(
      `Only ${pool.length} eligible participant${pool.length === 1 ? "" : "s"} for ${winnerCount} winner${winnerCount === 1 ? "" : "s"}`,
    );

  const a = [...pool];
  const total = Math.min(a.length, winnerCount + backupCount); // backups are capped by the pool size
  for (let i = 0; i < total; i++) {
    const j = rng(i, a.length);
    if (!Number.isInteger(j) || j < i || j >= a.length) throw new DrawError("Random source returned an out-of-range value");
    [a[i], a[j]] = [a[j], a[i]];
  }
  return { winners: a.slice(0, winnerCount), backups: a.slice(winnerCount, total) };
}
