import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { PRODUCTS, randInt } from "../money";

export const GAME_ID = "shopping";
/** Shopping lists per round. */
export const PUZZLES = 3;

export interface ShoppingLevel {
  level: number;
  /** How many products make up the sum. */
  pick: number;
  /** Products on the shelf. */
  shelf: number;
  /** Prices are multiples of this many cents. */
  step: number;
  /** Highest price of one product, in cents. */
  maxPrice: number;
}

export const LEVELS: ShoppingLevel[] = [
  { level: 1, pick: 2, shelf: 4, step: 100, maxPrice: 500 },
  { level: 2, pick: 2, shelf: 5, step: 100, maxPrice: 800 },
  { level: 3, pick: 3, shelf: 6, step: 100, maxPrice: 1000 },
  { level: 4, pick: 3, shelf: 6, step: 50, maxPrice: 1000 },
  { level: 5, pick: 4, shelf: 7, step: 50, maxPrice: 1200 },
  { level: 6, pick: 4, shelf: 8, step: 10, maxPrice: 1000 },
  { level: 7, pick: 4, shelf: 9, step: 10, maxPrice: 2000 },
  { level: 8, pick: 4, shelf: 10, step: 5, maxPrice: 2000 },
  { level: 9, pick: 5, shelf: 10, step: 1, maxPrice: 1500 },
  { level: 10, pick: 5, shelf: 12, step: 1, maxPrice: 2000 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 5, adult: 6 };

export interface Product {
  emoji: string;
  price: number;
}
export interface Puzzle {
  shelf: Product[];
  /** The money in the wallet: spend exactly this. */
  budget: number;
  /** Indices of one way to do it. */
  solution: number[];
}

export function buildPuzzle(cfg: ShoppingLevel, rng: () => number = Math.random): Puzzle {
  const top = Math.max(1, Math.floor(cfg.maxPrice / cfg.step));
  const shelf = shuffle(PRODUCTS, rng)
    .slice(0, cfg.shelf)
    .map(emoji => ({ emoji, price: cfg.step * randInt(1, top, rng) }));
  const solution = shuffle(shelf.map((_, i) => i), rng).slice(0, cfg.pick);
  return { shelf, budget: solution.reduce((n, i) => n + shelf[i].price, 0), solution };
}

export const sumOf = (p: Puzzle, picked: Iterable<number>) => [...picked].reduce((n, i) => n + p.shelf[i].price, 0);

/**
 * Stars from the times a basket went over the money. Finding the exact sum is a search, and a search runs into the limit now and then:
 * one product in eight of the shelf may be tried and overshoot for free, so the same count of overshoots is
 * a slip on a small shelf and ordinary trying on a big one. One slip beyond that keeps three stars; four are real struggle.
 */
export const freeOvershoots = (cfg: ShoppingLevel) => (cfg.shelf * PUZZLES) / 8;
export const starsForPuzzles = (cfg: ShoppingLevel, puzzles: number, mistakes: number): Stars =>
  starsFor(puzzles / (puzzles + Math.max(0, mistakes - freeOvershoots(cfg))));
