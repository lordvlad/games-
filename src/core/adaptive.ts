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

/**
 * Update after a round. A level is left upwards only after a few 3-star rounds at it, so one lucky round never moves a player on:
 * 3 stars counts one towards the next level, 2 stars changes nothing, 1 star takes one back (and at none, drops a level, landing
 * one short of moving up again). The top level keeps its count just below the next step.
 */
export function nextRating(rating: number, stars: Stars, maxLevel: number): number {
  const level = levelOf(rating, maxLevel);
  const threes = threesOf(rating, maxLevel);
  const at = (l: number, t: number) => l + t / THREES_TO_LEVEL_UP;
  if (stars === 2) return at(level, threes);
  if (stars === 3) {
    if (threes + 1 < THREES_TO_LEVEL_UP) return at(level, threes + 1);
    return level >= maxLevel ? at(level, THREES_TO_LEVEL_UP - 1) : at(level + 1, 0);
  }
  if (threes > 0) return at(level, threes - 1);
  return level <= 1 ? at(1, 0) : at(level - 1, THREES_TO_LEVEL_UP - 1);
}

/** Starting level per age band, as a rating. */
export type StartLevels = Record<Band, number>;
