import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "ladder";

export interface LadderLevel {
  level: number;
  tokens: number;
  /** Numbers are drawn from 1..max. */
  max: number;
  /** Colours; each colour is its own ladder that must be tapped in order. */
  colors: number;
  /** How many of those colours count down instead of up. */
  down: number;
}

// Tiles of one colour are sorted on its own, so extra colours split the scanning work; the boards grow with every level so the
// effort (see parSeconds) rises steadily instead of dropping when colours arrive.
export const LEVELS: LadderLevel[] = [
  { level: 1, tokens: 4, max: 9, colors: 1, down: 0 },
  { level: 2, tokens: 6, max: 20, colors: 1, down: 0 },
  { level: 3, tokens: 8, max: 50, colors: 1, down: 0 },
  { level: 4, tokens: 10, max: 99, colors: 1, down: 0 },
  { level: 5, tokens: 14, max: 50, colors: 2, down: 0 },
  { level: 6, tokens: 16, max: 50, colors: 2, down: 0 },
  { level: 7, tokens: 18, max: 99, colors: 3, down: 0 },
  { level: 8, tokens: 18, max: 99, colors: 2, down: 1 },
  { level: 9, tokens: 22, max: 99, colors: 3, down: 1 },
  { level: 10, tokens: 24, max: 99, colors: 3, down: 2 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

export const WRONG_PENALTY_S = 2;

export interface Tile {
  id: number;
  n: number;
  color: number;
  jx: number;
  jy: number;
}

export interface Deal {
  tiles: Tile[];
  /** Per colour: the numbers in the order they must be tapped. */
  chains: number[][];
  /** Per colour: counts down. */
  down: boolean[];
}

export function buildDeal(cfg: LadderLevel, rng: () => number = Math.random): Deal {
  const nums = shuffle(Array.from({ length: cfg.max }, (_, i) => i + 1), rng).slice(0, cfg.tokens);
  const color = shuffle(Array.from({ length: cfg.tokens }, (_, i) => i % cfg.colors), rng);
  const down = shuffle(Array.from({ length: cfg.colors }, (_, c) => c), rng).slice(0, cfg.down);
  const isDown = Array.from({ length: cfg.colors }, (_, c) => down.includes(c));
  const chains = Array.from({ length: cfg.colors }, (_, c) => {
    const own = nums.filter((_, i) => color[i] === c).sort((a, b) => a - b);
    return isDown[c] ? own.reverse() : own;
  });
  const tiles = nums.map((n, id) => ({ id, n, color: color[id], jx: rng(), jy: rng() }));
  return { tiles, chains, down: isDown };
}

const bandPace: Record<Band, number> = { tiny: 2.6, kid: 1.6, teen: 1.15, adult: 1 };

/**
 * Time (s) a competent player of the band needs at an unhurried pace: a second to take in the board, then per tap 0.6 s to aim
 * and tap plus a scan for the next number among the tiles of its own colour still on the table (0.09 s each; bigger numbers,
 * counting down and several colours to tell apart slow the scan). Dealt colours are split evenly.
 */
export function parSeconds(cfg: LadderLevel, band: Band): number {
  const range = (cfg.max > 9 ? 1.3 : 1) * (cfg.max > 50 ? 1.2 : 1) * (1 + 0.1 * (cfg.colors - 1));
  let seconds = 1;
  for (let c = 0; c < cfg.colors; c++) {
    const own = Math.floor(cfg.tokens / cfg.colors) + (c < cfg.tokens % cfg.colors ? 1 : 0);
    const scan = 0.09 * range * (c < cfg.down ? 1.25 : 1);
    seconds += 0.6 * own + (scan * own * (own + 1)) / 2;
  }
  return seconds * bandPace[band];
}

export const starsForTime = (cfg: LadderLevel, band: Band, seconds: number): Stars => starsFor(parSeconds(cfg, band) / Math.max(0.1, seconds));
