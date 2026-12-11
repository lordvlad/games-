import { starsFor } from "../../core/adaptive";
import type { Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { pickSymbols, shuffle } from "../symbols";

export const GAME_ID = "pairs";

export interface PairsLevel {
  level: number;
  /** Cards on the table. Only `pairs` symbols appear twice; every other card is a one-off to ignore. */
  tokens: number;
  pairs: number;
  /** All symbols come from one themed pool, so they are harder to tell apart. */
  lookAlike: boolean;
  /** Every symbol is turned by a random angle. */
  rotate: boolean;
}

export const LEVELS: PairsLevel[] = [
  { level: 1, tokens: 6, pairs: 1, lookAlike: false, rotate: false },
  { level: 2, tokens: 8, pairs: 2, lookAlike: false, rotate: false },
  { level: 3, tokens: 10, pairs: 2, lookAlike: false, rotate: false },
  { level: 4, tokens: 12, pairs: 3, lookAlike: false, rotate: false },
  { level: 5, tokens: 14, pairs: 3, lookAlike: false, rotate: false },
  { level: 6, tokens: 16, pairs: 4, lookAlike: false, rotate: true },
  { level: 7, tokens: 18, pairs: 4, lookAlike: false, rotate: true },
  { level: 8, tokens: 20, pairs: 5, lookAlike: true, rotate: true },
  { level: 9, tokens: 22, pairs: 6, lookAlike: true, rotate: true },
  { level: 10, tokens: 24, pairs: 7, lookAlike: true, rotate: true },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

/** Seconds added to the clock for tapping two cards that do not match. */
export const WRONG_PENALTY_S = 2;

export interface Token {
  id: number;
  symbol: string;
  /** Rotation of the symbol on its card, degrees. */
  rot: number;
  /** Where the card sits inside its table cell, 0..1 each way. Fractions, so a resize never reshuffles the table. */
  jx: number;
  jy: number;
}

export function buildTokens(cfg: PairsLevel, rng: () => number = Math.random): Token[] {
  // pairs + one-offs, all different symbols; the first `pairs` of them are dealt twice
  const symbols = pickSymbols(cfg.tokens - cfg.pairs, cfg.lookAlike, rng);
  return shuffle([...symbols.slice(0, cfg.pairs), ...symbols], rng).map((symbol, id) => ({
    id,
    symbol,
    rot: cfg.rotate ? Math.round(rng() * 360) : Math.round((rng() - 0.5) * 16),
    jx: rng(),
    jy: rng(),
  }));
}

const bandPace: Record<Band, number> = { tiny: 2.2, kid: 1.5, teen: 1.15, adult: 1 };

/** Time (s) for an excellent run: every pair means scanning the whole table, which costs more with more cards, look-alikes and turned symbols. */
export function parSeconds(cfg: PairsLevel, band: Band): number {
  const perPair = (2 + 0.15 * cfg.tokens) * (cfg.rotate ? 1.2 : 1) * (cfg.lookAlike ? 1.3 : 1);
  return cfg.pairs * perPair * bandPace[band];
}

/** 1 = par pace; 3 stars within roughly 1.5x par, 2 within 2.2x. */
export function starsForTime(cfg: PairsLevel, band: Band, seconds: number): Stars {
  return starsFor(parSeconds(cfg, band) / Math.max(0.1, seconds));
}

export interface Table {
  cols: number;
  rows: number;
  cell: number;
  /** Card diameter. */
  d: number;
  /** Top-left of the grid inside the table area. */
  ox: number;
  oy: number;
}

/** Splits a w*h area into the grid whose square cells are largest for `n` cards, cards a little smaller than their cell. */
export function layoutTable(w: number, h: number, n: number, maxD = 120): Table {
  let best: Table = { cols: 1, rows: n, cell: 0, d: 0, ox: 0, oy: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cell = Math.floor(Math.min(w / cols, h / rows));
    if (cell > best.cell) best = { cols, rows, cell, d: 0, ox: (w - cols * cell) / 2, oy: (h - rows * cell) / 2 };
  }
  best.d = Math.min(maxD, Math.floor(best.cell * 0.84));
  return best;
}

/** Top-left of card `index`, scattered inside its own cell so cards never overlap. A short last row is centred. */
export function placeToken(table: Table, index: number, n: number, tk: Pick<Token, "jx" | "jy">): { x: number; y: number } {
  const col = index % table.cols;
  const row = Math.floor(index / table.cols);
  const inRow = row === table.rows - 1 ? n - row * table.cols : table.cols;
  const slack = table.cell - table.d;
  return {
    x: table.ox + ((table.cols - inRow) * table.cell) / 2 + col * table.cell + tk.jx * slack,
    y: table.oy + row * table.cell + tk.jy * slack,
  };
}
