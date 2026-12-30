import { starsFor, type Stars } from "../../core/adaptive";
import type { Lang } from "../../core/i18n";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { candidates, FILLER, type Pos, type Word } from "./lexicon";

export const GAME_ID = "words";

/** Reading directions in the order they are introduced: across, down, diagonal down, diagonal up, then backwards. */
export const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] as const;

export interface WordsLevel {
  level: number;
  /** Grid is size x size (never smaller than the band's minimum). */
  size: number;
  words: number;
  /** Word length wanted at this level. */
  minLen: number;
  maxLen: number;
  /** The first `dirs` entries of DIRS are used. */
  dirs: number;
  /** Share of adjectives / verbs among the words; the rest are nouns. */
  adj: number;
  verb: number;
}

/*
 * Rules of thumb from puzzle-maker and teacher sources (no formal norms exist): pre-K 5x5 with 3 short words across only;
 * ages 6-8 about 10x10 with 6-10 words across/down; diagonals from 7-8, backward words from about 10; grid size is the main
 * difficulty dial; older solvers take 12x12 and up. The ladder below grows the grid by one row and column per level (a player's search
 * time per level then rises by about a third each step, see `parSeconds`), and the backward directions come in one by one.
 */
export const LEVELS: WordsLevel[] = [
  { level: 1, size: 5, words: 3, minLen: 3, maxLen: 4, dirs: 1, adj: 0, verb: 0 },
  { level: 2, size: 6, words: 4, minLen: 3, maxLen: 5, dirs: 2, adj: 0, verb: 0 },
  { level: 3, size: 7, words: 5, minLen: 3, maxLen: 5, dirs: 2, adj: 0, verb: 0 },
  { level: 4, size: 8, words: 6, minLen: 4, maxLen: 6, dirs: 3, adj: 0, verb: 0 },
  { level: 5, size: 9, words: 7, minLen: 4, maxLen: 6, dirs: 3, adj: 0.3, verb: 0 },
  { level: 6, size: 10, words: 8, minLen: 4, maxLen: 7, dirs: 3, adj: 0.3, verb: 0 },
  { level: 7, size: 11, words: 9, minLen: 4, maxLen: 7, dirs: 4, adj: 0.25, verb: 0.25 },
  { level: 8, size: 12, words: 9, minLen: 5, maxLen: 8, dirs: 5, adj: 0.25, verb: 0.25 },
  { level: 9, size: 13, words: 10, minLen: 5, maxLen: 9, dirs: 6, adj: 0.25, verb: 0.25 },
  { level: 10, size: 14, words: 11, minLen: 5, maxLen: 10, dirs: 8, adj: 0.25, verb: 0.25 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

/**
 * Vocabulary floor per age band: the words always come from the band's own tiers, however easy the level
 * (a teenager never gets "cat"). Tiers only reach up to `ceil` from level 5, so early levels stay at the band's own level.
 */
export const BANDS: Record<Band, { floor: number; ceil: number; minLen: number; minSize: number }> = {
  tiny: { floor: 1, ceil: 2, minLen: 3, minSize: 5 },
  kid: { floor: 2, ceil: 3, minLen: 4, minSize: 6 },
  teen: { floor: 3, ceil: 4, minLen: 5, minSize: 8 },
  adult: { floor: 3, ceil: 4, minLen: 5, minSize: 8 },
};

/** Choosing the word language is offered to older players, or once the game is hard. */
export const canPickLang = (band: Band, level: number) => band === "teen" || band === "adult" || level >= 6;

export interface Placed {
  word: Word;
  cells: [number, number][];
}
export interface Puzzle {
  size: number;
  grid: string[][];
  words: Placed[];
}

const related = (a: string, b: string) => {
  const r = [...b].reverse().join("");
  return a.includes(b) || b.includes(a) || a.includes(r) || r.includes(a);
};

/** The words of one puzzle: quotas per part of speech, taken from the band's tiers and the level's lengths, relaxing step by step if a list runs short. */
export function pickWords(cfg: WordsLevel, band: Band, lang: Lang, rng: () => number = Math.random): Word[] {
  const b = BANDS[band];
  const size = Math.max(cfg.size, b.minSize);
  const hi = cfg.level <= 4 ? b.floor : b.ceil;
  const lo = Math.max(cfg.minLen, b.minLen);
  const max = Math.min(cfg.maxLen, size);
  /** Tier window and length window per stage, widening step by step. */
  const stages: { tier: [number, number]; len: [number, number] }[] = [
    { tier: [b.floor, hi], len: [lo, max] },
    { tier: [b.floor, hi], len: [b.minLen, max] },
    { tier: [b.floor, hi], len: [b.minLen, size] },
    { tier: [b.floor, b.ceil], len: [b.minLen, size] },
    { tier: [1, b.ceil], len: [1, size] },
  ];
  const picked: Word[] = [];
  const take = (pos: Pos, n: number) => {
    for (const { tier, len } of stages) {
      for (const w of shuffle(candidates(lang, pos, tier, len), rng)) {
        if (n <= 0) return;
        if (picked.some(p => related(p.w, w.w))) continue;
        picked.push(w);
        n--;
      }
    }
  };
  const adj = Math.round(cfg.words * cfg.adj);
  const verb = Math.round(cfg.words * cfg.verb);
  take("a", adj);
  take("v", verb);
  take("n", cfg.words - picked.length);
  return picked;
}

const key = (c: number, r: number) => `${c},${r}`;

/** Share of words that are laid across an existing word when a crossing is possible. Real puzzles interlock; pure random placement almost never does. */
const CROSS_SHARE = 0.7;

function place(words: Word[], size: number, dirs: number, rng: () => number): Puzzle | null {
  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(""));
  const placed: Placed[] = [];
  /** How many placed words use each cell. */
  const uses: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  for (const word of [...words].sort((a, b) => b.w.length - a.w.length)) {
    const letters = [...word.w.toUpperCase()];
    // every legal spot: letters fit, and the word is not just lying on top of others
    const fits: { cells: [number, number][]; shared: number }[] = [];
    for (let d = 0; d < dirs; d++) {
      const [dx, dy] = DIRS[d];
      for (let r0 = 0; r0 < size; r0++)
        for (let c0 = 0; c0 < size; c0++) {
          const c1 = c0 + dx * (letters.length - 1);
          const r1 = r0 + dy * (letters.length - 1);
          if (c1 < 0 || c1 >= size || r1 < 0 || r1 >= size) continue;
          const cells = letters.map((_, i) => [c0 + dx * i, r0 + dy * i] as [number, number]);
          if (!cells.every(([c, r], i) => grid[r][c] === "" || grid[r][c] === letters[i])) continue;
          const shared = cells.filter(([c, r]) => grid[r][c] !== "").length;
          if (shared === cells.length) continue;
          // no earlier word may lose its last cell of its own to this one
          const mine = new Set(cells.map(([c, r]) => `${c},${r}`));
          const smothers = placed.some(
            p => p.cells.some(([c, r]) => mine.has(`${c},${r}`)) && !p.cells.some(([c, r]) => !mine.has(`${c},${r}`) && uses[r][c] === 1),
          );
          if (!smothers) fits.push({ cells, shared });
        }
    }
    if (!fits.length) return null;
    const crossing = fits.filter(f => f.shared > 0);
    const pool = crossing.length && rng() < CROSS_SHARE ? crossing : fits;
    const { cells } = pool[Math.floor(rng() * pool.length)];
    cells.forEach(([c, r], i) => {
      grid[r][c] = letters[i];
      uses[r][c]++;
    });
    placed.push({ word, cells });
  }
  return { size, grid, words: placed };
}

export function buildPuzzle(cfg: WordsLevel, band: Band, lang: Lang, rng: () => number = Math.random): Puzzle {
  const size = Math.max(cfg.size, BANDS[band].minSize);
  let puzzle: Puzzle | null = null;
  for (let i = 0; i < 40 && !puzzle; i++) puzzle = place(pickWords(cfg, band, lang, rng), size, cfg.dirs, rng);
  puzzle ??= place(pickWords(cfg, band, lang, rng).slice(0, 3), size, cfg.dirs, rng)!;
  const filler = FILLER[lang];
  puzzle.grid.forEach(row => row.forEach((v, c) => { if (!v) row[c] = filler[Math.floor(rng() * filler.length)]; }));
  return puzzle;
}

/** The straight run of cells from `a` towards `p`: snapped to one of the 8 directions, kept inside the grid. */
export function snapLine(a: readonly [number, number], p: readonly [number, number], size: number): [number, number][] {
  const dx = p[0] - a[0];
  const dy = p[1] - a[1];
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  let sx = Math.sign(dx);
  let sy = Math.sign(dy);
  let n: number;
  if (ax >= 2 * ay) {
    sy = 0;
    n = ax;
  } else if (ay >= 2 * ax) {
    sx = 0;
    n = ay;
  } else n = Math.round((ax + ay) / 2);
  while (n > 0 && (a[0] + sx * n < 0 || a[0] + sx * n >= size || a[1] + sy * n < 0 || a[1] + sy * n >= size)) n--;
  return Array.from({ length: n + 1 }, (_, i) => [a[0] + sx * i, a[1] + sy * i] as [number, number]);
}

/** The listed word spelled by these cells, forwards or backwards, if it is not found yet. */
export function matchCells(puzzle: Puzzle, cells: readonly (readonly [number, number])[], found: ReadonlySet<string>): Word | null {
  if (cells.length < 2) return null;
  const s = cells.map(([c, r]) => puzzle.grid[r][c]).join("");
  const rev = [...s].reverse().join("");
  return puzzle.words.find(p => !found.has(p.word.w) && (p.word.w.toUpperCase() === s || p.word.w.toUpperCase() === rev))?.word ?? null;
}

export const cellKey = key;

const bandPace: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.25, adult: 1 };

/** Relative effort of scanning for a word when the first `n` directions are in use: diagonals and backwards words are harder to spot. */
const SCAN = [1, 1.25, 1.5, 1.75, 2, 2.2, 2.3, 2.4];

/**
 * Time (s) for an excellent run: per word about 3 s to read it and drag over it, plus a search of the whole grid (0.045 s a cell, more
 * with more directions). A competent player of the band takes about 1.1 times this; the time is the only thing that counts here.
 */
export const parSeconds = (cfg: WordsLevel, band: Band) => {
  const size = Math.max(cfg.size, BANDS[band].minSize);
  return 0.9 * cfg.words * (3.2 + 0.045 * size * size * SCAN[cfg.dirs - 1]) * bandPace[band];
};
/** Up to about 1.7 times par earns three stars, up to 2.9 times two (the ratio is softened so a clean, slow search is never one star). */
export const starsForTime = (cfg: WordsLevel, band: Band, seconds: number): Stars =>
  starsFor(Math.min(1, parSeconds(cfg, band) / Math.max(0.1, seconds)) ** 0.75);
