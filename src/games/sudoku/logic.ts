import { starsFor } from "../../core/adaptive";
import type { Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "sudoku";

export type Rng = () => number;

// ---- grids ----

/** A square grid of n x n cells in boxes of `br` rows by `bc` columns (n = br * bc). Symbols are 1..n, 0 is an empty cell. */
export interface Spec {
  n: number;
  br: number;
  bc: number;
}

export const SPECS: Record<4 | 6 | 9, Spec> = {
  4: { n: 4, br: 2, bc: 2 },
  6: { n: 6, br: 2, bc: 3 },
  9: { n: 9, br: 3, bc: 3 },
};

export const rowOf = (s: Spec, c: number) => Math.floor(c / s.n);
export const colOf = (s: Spec, c: number) => c % s.n;
export const boxOf = (s: Spec, c: number) => Math.floor(rowOf(s, c) / s.br) * (s.n / s.bc) + Math.floor(colOf(s, c) / s.bc);

interface Geometry {
  /** Rows, columns and boxes, as lists of cell indices. */
  units: number[][];
  /** For each cell the other cells that share a unit with it. */
  peers: number[][];
}
const geo = new Map<Spec, Geometry>();

/** Rows, columns and boxes of a grid, and every cell's peers (computed once per spec). */
export function geometry(s: Spec): Geometry {
  let g = geo.get(s);
  if (g) return g;
  const cells = s.n * s.n;
  const units: number[][] = [];
  for (let i = 0; i < s.n; i++) units.push(Array.from({ length: s.n }, (_, k) => i * s.n + k));
  for (let i = 0; i < s.n; i++) units.push(Array.from({ length: s.n }, (_, k) => k * s.n + i));
  const boxes: number[][] = Array.from({ length: s.n }, () => []);
  for (let c = 0; c < cells; c++) boxes[boxOf(s, c)].push(c);
  units.push(...boxes);
  const peers = Array.from({ length: cells }, (_, c) => {
    const set = new Set<number>();
    for (const u of units) if (u.includes(c)) for (const o of u) if (o !== c) set.add(o);
    return [...set];
  });
  g = { units, peers };
  geo.set(s, g);
  return g;
}

/** Peers of `cell` currently holding `v`: what a placement of `v` there would clash with. */
export const clashes = (s: Spec, grid: ArrayLike<number>, cell: number, v: number) => geometry(s).peers[cell].filter(p => grid[p] === v);

/** Digits not yet used in the row, column or box of `cell`, as a bitmask (bit d-1 = digit d). */
export function freeDigits(s: Spec, grid: ArrayLike<number>, cell: number): number {
  let used = 0;
  for (const p of geometry(s).peers[cell]) if (grid[p]) used |= 1 << (grid[p] - 1);
  return ((1 << s.n) - 1) & ~used;
}

const bits = (m: number) => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};

// ---- exact solver (backtracking) ----

/** Backtracking over the cell with the fewest options. Counts solutions up to `limit`, optionally returning the first one found. */
function search(s: Spec, givens: ArrayLike<number>, limit: number, rng?: Rng): { count: number; first: number[] | null } {
  const cells = s.n * s.n;
  const grid = Array.from(givens);
  const row = new Array<number>(s.n).fill(0);
  const col = new Array<number>(s.n).fill(0);
  const box = new Array<number>(s.n).fill(0);
  for (let c = 0; c < cells; c++) {
    const v = grid[c];
    if (!v) continue;
    const m = 1 << (v - 1);
    const r = rowOf(s, c), k = colOf(s, c), b = boxOf(s, c);
    if (row[r] & m || col[k] & m || box[b] & m) return { count: 0, first: null };
    row[r] |= m;
    col[k] |= m;
    box[b] |= m;
  }
  const full = (1 << s.n) - 1;
  let count = 0;
  let first: number[] | null = null;
  const go = (): void => {
    let best = -1, bestMask = 0, bestN = 99;
    for (let c = 0; c < cells; c++) {
      if (grid[c]) continue;
      const m = full & ~(row[rowOf(s, c)] | col[colOf(s, c)] | box[boxOf(s, c)]);
      const k = bits(m);
      if (k < bestN) {
        best = c;
        bestMask = m;
        bestN = k;
        if (k <= 1) break;
      }
    }
    if (best < 0) {
      count++;
      if (!first) first = grid.slice();
      return;
    }
    const digits: number[] = [];
    for (let d = 1; d <= s.n; d++) if (bestMask & (1 << (d - 1))) digits.push(d);
    const r = rowOf(s, best), k = colOf(s, best), b = boxOf(s, best);
    for (const d of rng ? shuffle(digits, rng) : digits) {
      const m = 1 << (d - 1);
      grid[best] = d;
      row[r] |= m;
      col[k] |= m;
      box[b] |= m;
      go();
      row[r] &= ~m;
      col[k] &= ~m;
      box[b] &= ~m;
      grid[best] = 0;
      if (count >= limit) return;
    }
  };
  go();
  return { count, first };
}

/** Number of solutions of a puzzle, counted up to `limit` (2 is enough to tell "unique" from "several"). */
export const countSolutions = (s: Spec, givens: ArrayLike<number>, limit = 2) => search(s, givens, limit).count;

/** The first solution found, or null if there is none. */
export const solve = (s: Spec, givens: ArrayLike<number>) => search(s, givens, 1).first;

/** A random complete grid. */
export const randomSolution = (s: Spec, rng: Rng) => search(s, new Array(s.n * s.n).fill(0), 1, rng).first!;

// ---- human techniques ----

/** Techniques in the order a person learns them. A puzzle's rating is the hardest one it cannot be solved without. */
export type Tech = 1 | 2 | 3 | 4;

export interface Rating {
  /** Solved completely with techniques up to the allowed one (which also proves the solution unique). */
  solved: boolean;
  /** Hardest technique that was needed (0 for a grid that is already full). */
  tech: number;
  /** How often each technique fired (index = technique). */
  uses: number[];
}

/**
 * Solves like a person with pencil marks, always using the easiest technique that makes progress:
 * 1 naked single (a cell with one digit left), 2 hidden single (a digit with one place left in a row, column or box),
 * 3 locked candidates (pointing and claiming: a digit confined to the overlap of a box and a line is removed elsewhere on the line / in the box),
 * 4 naked pair (two cells of a unit with the same two digits: those digits go from the rest of the unit).
 */
export function rate(s: Spec, puzzle: ArrayLike<number>, maxTech: Tech = 4): Rating {
  const { units, peers } = geometry(s);
  const cells = s.n * s.n;
  const full = (1 << s.n) - 1;
  const val = Array.from(puzzle);
  const cand = new Array<number>(cells).fill(0);
  for (let c = 0; c < cells; c++) if (!val[c]) cand[c] = freeDigits(s, val, c);
  const uses = [0, 0, 0, 0, 0];
  let tech = 0;
  let empty = val.filter(v => !v).length;

  const place = (c: number, d: number) => {
    val[c] = d;
    cand[c] = 0;
    empty--;
    for (const p of peers[c]) cand[p] &= ~(1 << (d - 1));
  };
  /** Removes digit bit(s) `m` from a cell; true if something changed. */
  const strip = (c: number, m: number) => {
    if (!val[c] && cand[c] & m) {
      cand[c] &= ~m;
      return true;
    }
    return false;
  };

  const nakedSingle = () => {
    for (let c = 0; c < cells; c++) {
      if (val[c] || bits(cand[c]) !== 1) continue;
      place(c, Math.log2(cand[c]) + 1);
      return true;
    }
    return false;
  };
  const hiddenSingle = () => {
    for (const u of units) {
      for (let d = 0; d < s.n; d++) {
        const m = 1 << d;
        let at = -1, k = 0;
        for (const c of u) if (!val[c] && cand[c] & m) { at = c; k++; }
        if (k === 1) {
          place(at, d + 1);
          return true;
        }
      }
    }
    return false;
  };
  const locked = () => {
    const rows = units.slice(0, s.n), cols = units.slice(s.n, 2 * s.n), boxes = units.slice(2 * s.n);
    let changed = false;
    for (let d = 0; d < s.n; d++) {
      const m = 1 << d;
      const spots = (u: number[]) => u.filter(c => !val[c] && cand[c] & m);
      for (const b of boxes) {
        const at = spots(b);
        if (at.length < 2) continue;
        // Pointing: the digit stays within one row / column of the box, so the rest of that line loses it.
        if (at.every(c => rowOf(s, c) === rowOf(s, at[0]))) for (const c of rows[rowOf(s, at[0])]) if (boxOf(s, c) !== boxOf(s, at[0])) changed = strip(c, m) || changed;
        if (at.every(c => colOf(s, c) === colOf(s, at[0]))) for (const c of cols[colOf(s, at[0])]) if (boxOf(s, c) !== boxOf(s, at[0])) changed = strip(c, m) || changed;
        if (changed) return true;
      }
      // Claiming: within a line the digit stays inside one box, so the rest of that box loses it.
      for (const line of [...rows, ...cols]) {
        const at = spots(line);
        if (at.length < 2 || !at.every(c => boxOf(s, c) === boxOf(s, at[0]))) continue;
        for (const c of boxes[boxOf(s, at[0])]) if (!line.includes(c)) changed = strip(c, m) || changed;
        if (changed) return true;
      }
    }
    return false;
  };
  const nakedPair = () => {
    for (const u of units) {
      for (let i = 0; i < u.length; i++) {
        if (val[u[i]] || bits(cand[u[i]]) !== 2) continue;
        for (let j = i + 1; j < u.length; j++) {
          if (cand[u[j]] !== cand[u[i]]) continue;
          let changed = false;
          for (const c of u) if (c !== u[i] && c !== u[j]) changed = strip(c, cand[u[i]]) || changed;
          if (changed) return true;
        }
      }
    }
    return false;
  };
  const steps: [Tech, () => boolean][] = [[1, nakedSingle], [2, hiddenSingle], [3, locked], [4, nakedPair]];

  while (empty > 0) {
    // A cell without digits left or a hidden clash cannot happen for a valid puzzle; give up rather than loop.
    if (cand.some((m, c) => !val[c] && !(m & full))) break;
    let moved = false;
    for (const [t, step] of steps) {
      if (t > maxTech) break;
      if (step()) {
        uses[t]++;
        tech = Math.max(tech, t);
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
  return { solved: empty === 0, tech, uses };
}

// ---- levels ----

export interface SudokuLevel {
  level: number;
  /** Grid side: 4 (2x2 boxes), 6 (2x3 boxes) or 9 (3x3 boxes). */
  size: 4 | 6 | 9;
  /** Clues shown, inclusive. */
  givens: [number, number];
  /** The puzzle needs at least this technique... */
  minTech: Tech;
  /** ...and can be solved with this one and easier ones (so it never asks for guessing). */
  maxTech: Tech;
  /** Highlights (row, column, box and same-symbol) are on from the start; the player may switch them. */
  help: boolean;
  /** Seconds per empty cell for a grown-up at par; band pace scales it. */
  perCell: number;
}

export const LEVELS: SudokuLevel[] = [
  { level: 1, size: 4, givens: [11, 11], minTech: 1, maxTech: 1, help: true, perCell: 5 },
  { level: 2, size: 4, givens: [9, 9], minTech: 1, maxTech: 1, help: true, perCell: 5 },
  { level: 3, size: 4, givens: [7, 8], minTech: 1, maxTech: 1, help: true, perCell: 6 },
  { level: 4, size: 4, givens: [5, 6], minTech: 1, maxTech: 1, help: true, perCell: 6 },
  { level: 5, size: 6, givens: [19, 21], minTech: 1, maxTech: 1, help: true, perCell: 7 },
  { level: 6, size: 6, givens: [13, 15], minTech: 2, maxTech: 2, help: true, perCell: 9 },
  { level: 7, size: 9, givens: [38, 42], minTech: 1, maxTech: 1, help: true, perCell: 7 },
  { level: 8, size: 9, givens: [32, 36], minTech: 2, maxTech: 2, help: true, perCell: 9 },
  { level: 9, size: 9, givens: [24, 28], minTech: 3, maxTech: 3, help: false, perCell: 12 },
  { level: 10, size: 9, givens: [22, 26], minTech: 4, maxTech: 4, help: false, perCell: 16 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 3, teen: 5, adult: 7 };

/** Colour dots (each with its own inner mark) instead of digits: always on the first two levels, and for the youngest on every small grid. */
export const useDots = (cfg: Pick<SudokuLevel, "level" | "size">, band: Band) => cfg.level <= 2 || (band === "tiny" && cfg.size < 9);

// ---- puzzles ----

export interface Puzzle {
  spec: Spec;
  cfg: SudokuLevel;
  /** The clues (0 = empty). */
  givens: number[];
  solution: number[];
  rating: Rating;
}

/** Empty cells of a puzzle. */
export const emptyCount = (p: Pick<Puzzle, "givens">) => p.givens.filter(v => !v).length;

/**
 * Digs holes in a full grid in random order, keeping a hole only while the puzzle can still be solved with the level's techniques
 * (which implies one solution), until the target number of clues is reached or nothing more can go.
 */
function dig(spec: Spec, solution: number[], cfg: SudokuLevel, rng: Rng): number[] {
  const target = cfg.givens[0] + Math.floor(rng() * (cfg.givens[1] - cfg.givens[0] + 1));
  const grid = solution.slice();
  let left = grid.length;
  for (const c of shuffle(grid.map((_, i) => i), rng)) {
    if (left <= target) break;
    const v = grid[c];
    grid[c] = 0;
    if (rate(spec, grid, cfg.maxTech).solved) left--;
    else grid[c] = v;
  }
  return grid;
}

const MAX_TRIES = 2000;

const fits = (cfg: SudokuLevel, givens: number[], r: Rating) => {
  const k = givens.filter(Boolean).length;
  return r.solved && r.tech >= cfg.minTech && r.tech <= cfg.maxTech && k >= cfg.givens[0] && k <= cfg.givens[1];
};

/** A fresh puzzle for a level: unique solution (checked with the exact solver), rated by technique, clue count inside the level's range. */
export function generate(level: number, rng: Rng = Math.random): Puzzle {
  const cfg = LEVELS[level - 1];
  const spec = SPECS[cfg.size];
  for (let tries = 0; ; tries++) {
    const solution = randomSolution(spec, rng);
    const givens = dig(spec, solution, cfg, rng);
    const rating = rate(spec, givens, cfg.maxTech);
    // Safety net only (the level table is tuned so that it is practically never reached): stop insisting on the technique and clue range.
    const want = tries < MAX_TRIES ? cfg : { ...cfg, minTech: 1 as Tech, givens: [0, 81] as [number, number] };
    if (fits(want, givens, rating) && countSolutions(spec, givens) === 1) return { spec, cfg, givens, solution, rating };
  }
}

// ---- scoring ----

const bandPace: Record<Band, number> = { tiny: 2.5, kid: 1.6, teen: 1.2, adult: 1 };

/** Seconds for an unhurried solve: a few seconds of looking over the grid plus a few per empty cell, more for harder levels and for younger players. */
export function parSeconds(cfg: Pick<SudokuLevel, "perCell">, empties: number, band: Band): number {
  return Math.round((6 + cfg.perCell * empties) * bandPace[band]);
}

/** Highest star count a solve with this many hints can reach: one or two hints cap at 2 stars, three or more at 1. */
export const hintCap = (hints: number): Stars => (hints === 0 ? 3 : hints <= 2 ? 2 : 1);

/** Time at par or better scores 1, three times par 0.4; every wrong placement costs an eighth of the score. */
export function runScore(par: number, seconds: number, mistakes: number): number {
  const slow = Math.min(1, Math.max(0, (seconds / par - 1) / 2));
  return (1 - 0.6 * slow) * Math.max(0, 1 - 0.125 * mistakes);
}

export function starsForRun(par: number, seconds: number, mistakes: number, hints: number): Stars {
  return Math.min(starsFor(runScore(par, seconds, mistakes)), hintCap(hints)) as Stars;
}
