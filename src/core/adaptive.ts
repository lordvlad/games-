import type { Band } from "./types";

export type Stars = 1 | 2 | 3;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Level played next for a rating, within 1..maxLevel. */
export const levelOf = (rating: number, maxLevel: number) => clamp(Math.floor(rating), 1, maxLevel);

/** Performance 0..1 (1 = flawless) to a 1-3 star result. Shared by all games. */
export const starsFor = (score: number): Stars => (score >= 0.68 ? 3 : score >= 0.45 ? 2 : 1);

/**
 * Staircase update: a clean round moves a full level up, a decent one half a level, a struggle drops 3/4 of a level.
 * Players therefore settle where they win most rounds but still have to think, without ever being thrown by one bad round.
 */
export function nextRating(rating: number, stars: Stars, maxLevel: number): number {
  const delta = stars === 3 ? 1 : stars === 2 ? 0.5 : -0.75;
  return clamp(rating + delta, 1, maxLevel + 0.99);
}

/** Starting level per age band, as a rating. */
export type StartLevels = Record<Band, number>;
