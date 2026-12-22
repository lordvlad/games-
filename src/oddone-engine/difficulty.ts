/**
 * Difficulty: D = 40R + 20N + 15S + 10C + 10K + 5M, each part 0..1, total 0..100.
 *
 *  R rule cost / 10 (at most 1)          N noise facets / 5 (at most 1)        S 1 - distance between odd and shared value
 *  C (elements per option - 1) / 8       K 1 - lowest familiarity (0 without knowledge)       M (options - 4) / 4
 */
export interface DifficultyParts {
  R: number;
  N: number;
  S: number;
  C: number;
  K: number;
  M: number;
}

export interface DifficultyInput {
  cost: number;
  noiseFacets: number;
  /** Distance 0..1 between the odd and the shared value. */
  distance: number;
  /** Mean number of elements per option. */
  elements: number;
  /** Lowest familiarity among the pictograms shown, or null when the rule needs no knowledge. */
  familiarity: number | null;
  options: number;
}

export const WEIGHTS = { R: 40, N: 20, S: 15, C: 10, K: 10, M: 5 } as const;

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export function difficultyParts(i: DifficultyInput): DifficultyParts {
  return {
    R: clamp01(i.cost / 10),
    N: clamp01(i.noiseFacets / 5),
    S: clamp01(1 - i.distance),
    C: clamp01((i.elements - 1) / 8),
    K: i.familiarity === null ? 0 : clamp01(1 - i.familiarity),
    M: clamp01((i.options - 4) / 4),
  };
}

export function difficultyOf(parts: DifficultyParts): number {
  const d = WEIGHTS.R * parts.R + WEIGHTS.N * parts.N + WEIGHTS.S * parts.S + WEIGHTS.C * parts.C + WEIGHTS.K * parts.K + WEIGHTS.M * parts.M;
  return Math.round(d * 100) / 100;
}

export function difficulty(i: DifficultyInput): number {
  return difficultyOf(difficultyParts(i));
}
