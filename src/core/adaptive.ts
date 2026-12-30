import type { Band } from "./types";

export type Stars = 1 | 2 | 3;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Level played next for a rating, within 1..maxLevel. */
export const levelOf = (rating: number, maxLevel: number) => clamp(Math.floor(rating), 1, maxLevel);

/** Performance 0..1 (1 = flawless) to a 1-3 star result. Shared by all games. */
export const starsFor = (score: number): Stars => (score >= 0.68 ? 3 : score >= 0.45 ? 2 : 1);

/** Three-star rounds a player needs at a level before moving up. */
export const THREES_TO_LEVEL_UP = 3;

/** The rating is `level + threes / THREES_TO_LEVEL_UP`: the fraction counts the 3-star rounds collected at the current level. */
export const threesOf = (rating: number, maxLevel: number) => {
  const level = levelOf(rating, maxLevel);
  return Math.min(THREES_TO_LEVEL_UP - 1, Math.max(0, Math.round((rating - level) * THREES_TO_LEVEL_UP)));
};

/** Struggle a player may pile up at a level before moving down: a bad-luck run of one or two rounds never costs a level. */
export const LOWS_TO_LEVEL_DOWN = 3;

export interface Progress {
  /** `level + threes / THREES_TO_LEVEL_UP`, see `threesOf`. */
  rating: number;
  /** Struggle count: up by one for a 1-star round, down by one for 2 stars, cleared by 3 stars or a level change. */
  lows: number;
}

/**
 * Update after a round. A level is left upwards only after a few 3-star rounds at it, so one lucky round never moves a player on.
 * Going down needs sustained struggle: the first 1-star round costs nothing, the second in a row takes back one 3-star round,
 * the third drops a level (landing one short of moving up again). The top level keeps its count just below the next step.
 */
export function nextRating({ rating, lows }: Progress, stars: Stars, maxLevel: number): Progress {
  const level = levelOf(rating, maxLevel);
  const threes = threesOf(rating, maxLevel);
  const at = (l: number, t: number, low: number): Progress => ({ rating: l + t / THREES_TO_LEVEL_UP, lows: low });
  if (stars === 2) return at(level, threes, Math.max(0, lows - 1));
  if (stars === 3) {
    if (threes + 1 < THREES_TO_LEVEL_UP) return at(level, threes + 1, 0);
    return level >= maxLevel ? at(level, THREES_TO_LEVEL_UP - 1, 0) : at(level + 1, 0, 0);
  }
  const low = lows + 1;
  if (low >= LOWS_TO_LEVEL_DOWN) return level <= 1 ? at(1, 0, 0) : at(level - 1, THREES_TO_LEVEL_UP - 1, 0);
  return at(level, low > 1 ? Math.max(0, threes - 1) : threes, low);
}

/** Starting level per age band, as a rating. */
export type StartLevels = Record<Band, number>;
