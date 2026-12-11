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

export const LEVELS: LadderLevel[] = [
  { level: 1, tokens: 4, max: 9, colors: 1, down: 0 },
  { level: 2, tokens: 6, max: 20, colors: 1, down: 0 },
  { level: 3, tokens: 8, max: 50, colors: 1, down: 0 },
  { level: 4, tokens: 10, max: 99, colors: 1, down: 0 },
  { level: 5, tokens: 8, max: 20, colors: 2, down: 0 },
  { level: 6, tokens: 10, max: 50, colors: 2, down: 0 },
  { level: 7, tokens: 12, max: 99, colors: 3, down: 0 },
  { level: 8, tokens: 10, max: 50, colors: 2, down: 1 },
  { level: 9, tokens: 12, max: 99, colors: 3, down: 1 },
  { level: 10, tokens: 15, max: 99, colors: 3, down: 2 },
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

const bandPace: Record<Band, number> = { tiny: 2.2, kid: 1.5, teen: 1.15, adult: 1 };

/** Time (s) for an excellent run: more tiles to scan, bigger numbers, several chains and counting down all slow the eye. */
export function parSeconds(cfg: LadderLevel, band: Band): number {
  const perTap = (0.8 + (cfg.max > 9 ? 0.2 : 0) + (cfg.max > 50 ? 0.2 : 0) + 0.25 * (cfg.colors - 1) + (cfg.down ? 0.3 : 0)) * (1 + 0.04 * cfg.tokens);
  return cfg.tokens * perTap * bandPace[band];
}

export const starsForTime = (cfg: LadderLevel, band: Band, seconds: number): Stars => starsFor(parSeconds(cfg, band) / Math.max(0.1, seconds));
