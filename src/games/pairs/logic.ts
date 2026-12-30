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
  /** Seconds per full turn of a symbol (each card has its own speed and direction); 0 = symbols stand still. */
  spin?: number;
  /** Seconds per blink: the symbol fades out for a third of that, every card out of step with the others; 0 = never. */
  blink?: number;
  /** Seconds per lap: cards wander in a small circle round their place; 0 = cards stay put. */
  drift?: number;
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
  // Moving tiers: the table is the same, but it no longer holds still.
  { level: 11, tokens: 24, pairs: 7, lookAlike: true, rotate: true, spin: 12 },
  { level: 12, tokens: 24, pairs: 7, lookAlike: true, rotate: true, blink: 3.2 },
  { level: 13, tokens: 24, pairs: 7, lookAlike: true, rotate: true, drift: 9 },
  { level: 14, tokens: 26, pairs: 8, lookAlike: true, rotate: true, spin: 9, blink: 2.8 },
  { level: 15, tokens: 26, pairs: 8, lookAlike: true, rotate: true, spin: 9, blink: 2.6, drift: 8 },
  { level: 16, tokens: 28, pairs: 9, lookAlike: true, rotate: true, spin: 6, blink: 2.2, drift: 6 },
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
  /** Seconds per turn, negative = anticlockwise; 0 = still. */
  spin: number;
  /** Blink period (s) and a negative delay so cards blink out of step; period 0 = never. */
  blink: number;
  blinkDelay: number;
  /** Lap time (s), a negative delay so cards are at different points of their lap, and the direction; lap 0 = still. */
  drift: number;
  driftDelay: number;
  driftDir: 1 | -1;
}

/** Spread around a nominal value so neighbours never move in lockstep. */
const around = (v: number, rng: () => number, spread = 0.3) => v * (1 - spread + 2 * spread * rng());

export function buildTokens(cfg: PairsLevel, rng: () => number = Math.random): Token[] {
  // pairs + one-offs, all different symbols; the first `pairs` of them are dealt twice
  const symbols = pickSymbols(cfg.tokens - cfg.pairs, cfg.lookAlike, rng);
  return shuffle([...symbols.slice(0, cfg.pairs), ...symbols], rng).map((symbol, id) => ({
    id,
    symbol,
    rot: cfg.rotate ? Math.round(rng() * 360) : Math.round((rng() - 0.5) * 16),
    // drifting cards sit mid-cell: their lap stays inside the slack, so they can never touch a neighbour
    jx: cfg.drift ? 0.5 : rng(),
    jy: cfg.drift ? 0.5 : rng(),
    spin: cfg.spin ? Math.round(around(cfg.spin, rng) * (rng() < 0.5 ? -1 : 1) * 10) / 10 : 0,
    blink: cfg.blink ? Math.round(around(cfg.blink, rng, 0.2) * 10) / 10 : 0,
    blinkDelay: cfg.blink ? -Math.round(rng() * cfg.blink * 10) / 10 : 0,
    drift: cfg.drift ? Math.round(around(cfg.drift, rng, 0.25) * 10) / 10 : 0,
    driftDelay: cfg.drift ? -Math.round(rng() * cfg.drift * 10) / 10 : 0,
    driftDir: rng() < 0.5 ? 1 : -1,
  }));
}

const bandPace: Record<Band, number> = { tiny: 2.5, kid: 1.6, teen: 1.15, adult: 1 };

/**
 * Time (s) a competent player of the band needs at an unhurried pace: about a second to take in the table, then per pair roughly
 * 2.6 s plus a little for every card on the table (looking for any matching pair gets easier as pairs multiply, so the cost per
 * pair stays nearly flat) and two taps. Look-alikes, turned symbols and moving cards slow the search.
 */
export function parSeconds(cfg: PairsLevel, band: Band): number {
  const moving = (cfg.spin ? 1.15 : 1) * (cfg.blink ? 1.25 : 1) * (cfg.drift ? 1.3 : 1);
  const perPair = (2.6 + 0.045 * cfg.tokens) * (cfg.rotate ? 1.2 : 1) * (cfg.lookAlike ? 1.3 : 1) * moving;
  return (1.2 + cfg.pairs * perPair) * bandPace[band];
}

/** 3 stars within roughly 1.5x par, 2 within 2.2x; a clean but slow solve is never 1 star at realistic times. */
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

/** Splits a w*h area into the grid whose square cells are largest for `n` cards, cards a little smaller than their cell (`fill` of it). */
export function layoutTable(w: number, h: number, n: number, maxD = 120, fill = 0.84): Table {
  let best: Table = { cols: 1, rows: n, cell: 0, d: 0, ox: 0, oy: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cell = Math.floor(Math.min(w / cols, h / rows));
    if (cell > best.cell) best = { cols, rows, cell, d: 0, ox: (w - cols * cell) / 2, oy: (h - rows * cell) / 2 };
  }
  best.d = Math.min(maxD, Math.floor(best.cell * fill));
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

/** Cards that drift get a smaller face (more room to wander); the others use the usual size. */
export const TABLE_FILL = { still: 0.84, drift: 0.68 };

/** Radius (px) of a drifting card's lap: it stays inside its cell's slack, so two neighbours keep at least a card's width apart. */
export const driftRadius = (table: Pick<Table, "cell" | "d">) => Math.max(0, ((table.cell - table.d) / 2) * 0.92);
