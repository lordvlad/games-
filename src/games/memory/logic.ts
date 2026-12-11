import { pickSymbols, shuffle } from "../symbols";
import { starsFor } from "../../core/adaptive";
import type { Band } from "../../core/types";

export interface MemoryLevel {
  level: number;
  cols: number;
  rows: number;
  /** How long all faces show before the round starts. */
  previewMs: number;
  /** All pairs come from one themed pool. */
  lookAlike: boolean;
}

export const LEVELS: MemoryLevel[] = [
  { level: 1, cols: 2, rows: 2, previewMs: 3500, lookAlike: false },
  { level: 2, cols: 3, rows: 2, previewMs: 3300, lookAlike: false },
  { level: 3, cols: 3, rows: 3, previewMs: 3200, lookAlike: false },
  { level: 4, cols: 4, rows: 3, previewMs: 3000, lookAlike: false },
  { level: 5, cols: 4, rows: 4, previewMs: 2800, lookAlike: false },
  { level: 6, cols: 5, rows: 4, previewMs: 2600, lookAlike: false },
  { level: 7, cols: 5, rows: 5, previewMs: 2300, lookAlike: false },
  { level: 8, cols: 6, rows: 5, previewMs: 2000, lookAlike: true },
  { level: 9, cols: 6, rows: 6, previewMs: 1600, lookAlike: true },
  { level: 10, cols: 7, rows: 6, previewMs: 1200, lookAlike: true },
];

export interface Card {
  id: number;
  emoji: string;
  /** Free centre card on odd boards: face up, never part of a pair. */
  free: boolean;
}

/** The free centre card on odd boards. Not a symbol of any pair. */
export const FREE_CARD = "⭐";

export function buildDeck(cfg: MemoryLevel, rng: () => number = Math.random): Card[] {
  const slots = cfg.cols * cfg.rows;
  const pairs = Math.floor(slots / 2);
  const picked = pickSymbols(pairs, cfg.lookAlike, rng);
  const faces = shuffle([...picked, ...picked], rng);
  if (slots % 2 === 1) faces.splice(Math.floor(slots / 2), 0, FREE_CARD);
  return faces.map((emoji, id) => ({ id, emoji, free: slots % 2 === 1 && id === Math.floor(slots / 2) }));
}

/** 1.0 = every pair found on the first try; falls as flips are wasted. */
export const score = (pairs: number, attempts: number) => pairs / Math.max(1, attempts);
export const starsForRound = (pairs: number, attempts: number) => starsFor(score(pairs, attempts));

/** Younger players get longer previews and more time to look at a mismatch. */
export const previewFor = (cfg: MemoryLevel, band: Band) => Math.round(cfg.previewMs * (band === "tiny" ? 1.5 : 1));
export const flipBackMs: Record<Band, number> = { tiny: 1100, kid: 950, teen: 800, adult: 700 };

export interface Fit {
  cols: number;
  rows: number;
  size: number;
}

/**
 * Largest square card size that fits a w*h area, trying the board both ways round
 * (wide screens prefer more columns, tall screens more rows).
 */
export function bestFit(w: number, h: number, cols: number, rows: number, gap: number, maxSize = 150): Fit {
  const attempt = (c: number, r: number): Fit => ({
    cols: c,
    rows: r,
    size: Math.max(0, Math.floor(Math.min(maxSize, (w - gap * (c - 1)) / c, (h - gap * (r - 1)) / r))),
  });
  const a = attempt(cols, rows);
  const b = attempt(rows, cols);
  return b.size > a.size ? b : a;
}

export const GAME_ID = "memory";
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 3, teen: 5, adult: 6 };
