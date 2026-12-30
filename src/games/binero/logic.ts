import { starsFor } from "../../core/adaptive";
import type { Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "binero";

export type Rng = () => number;

/** -1 empty, 0 dark disc, 1 light ring. Row-major, `n * n` cells. */
export type Grid = Int8Array;
export const EMPTY = -1;

/**
 * Deductions a person can make, cheapest first. A puzzle's rating is the dearest one its solution needs.
 *  1 - no three alike: a pair is closed on both ends, a gap between two alikes takes the other symbol
 *  2 - counting: a line that has all n/2 of one symbol is finished with the other
 *  3 - lookahead: write down every way to finish one line (balanced, no three alike); what all ways share is certain
 *  4 - uniqueness: ways that would copy a finished line of the same direction are crossed out as well
 */
export type Tech = 1 | 2 | 3 | 4;

export interface BineroLevel {
  level: number;
  /** Side of the square grid (even). */
  n: number;
  /** Target number of given cells; the generator carves down to it as far as the solving techniques allow. */
  givens: number;
  /** Dearest technique a puzzle of this level may need. */
  maxTech: Tech;
  /** Cheapest dearest-technique accepted (the generator retries until a puzzle needs at least this). */
  needTech: Tech;
  /** Rule breaks are highlighted as they happen (otherwise the player can switch it on). */
  marks: boolean;
}

export const LEVELS: BineroLevel[] = [
  { level: 1, n: 4, givens: 9, maxTech: 1, needTech: 1, marks: true },
  { level: 2, n: 4, givens: 6, maxTech: 2, needTech: 1, marks: true },
  { level: 3, n: 6, givens: 16, maxTech: 2, needTech: 1, marks: true },
  { level: 4, n: 6, givens: 12, maxTech: 3, needTech: 2, marks: true },
  { level: 5, n: 8, givens: 26, maxTech: 3, needTech: 2, marks: true },
  { level: 6, n: 8, givens: 20, maxTech: 3, needTech: 3, marks: true },
  { level: 7, n: 10, givens: 34, maxTech: 3, needTech: 3, marks: false },
  { level: 8, n: 10, givens: 30, maxTech: 4, needTech: 4, marks: false },
  { level: 9, n: 12, givens: 42, maxTech: 4, needTech: 4, marks: false },
  { level: 10, n: 12, givens: 34, maxTech: 4, needTech: 4, marks: false },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

// ---- lines and patterns ----

/** Cell index of position `i` on line `k` (o = 0: row, o = 1: column). */
const at = (n: number, o: 0 | 1, k: number, i: number) => (o === 0 ? k * n + i : i * n + k);

const cache = new Map<number, { list: number[]; set: Set<number> }>();

/** Every way to fill a line of `n` cells: half of each symbol, never three alike in a row. Bit i = cell i is a 1. */
export function patterns(n: number): number[] {
  return table(n).list;
}

function table(n: number) {
  let t = cache.get(n);
  if (!t) {
    const list: number[] = [];
    for (let p = 0; p < 1 << n; p++) {
      let ones = 0;
      for (let i = 0; i < n; i++) ones += (p >> i) & 1;
      if (ones !== n / 2) continue;
      let ok = true;
      for (let i = 0; i + 2 < n && ok; i++) {
        const a = (p >> i) & 1;
        if (a === ((p >> (i + 1)) & 1) && a === ((p >> (i + 2)) & 1)) ok = false;
      }
      if (ok) list.push(p);
    }
    t = { list, set: new Set(list) };
    cache.set(n, t);
  }
  return t;
}

let KM = 0;
let KV = 0;
/** Reads a line into the scratch masks KM (known cells) and KV (known ones). */
function read(g: Grid, n: number, o: 0 | 1, k: number) {
  KM = 0;
  KV = 0;
  for (let i = 0; i < n; i++) {
    const v = g[at(n, o, k, i)];
    if (v >= 0) {
      KM |= 1 << i;
      if (v) KV |= 1 << i;
    }
  }
}

/** Finished lines of each direction, with how often each pattern occurs. */
function finished(g: Grid, n: number): [Map<number, number>, Map<number, number>] {
  const full = (1 << n) - 1;
  const out: [Map<number, number>, Map<number, number>] = [new Map(), new Map()];
  for (const o of [0, 1] as const)
    for (let k = 0; k < n; k++) {
      read(g, n, o, k);
      if (KM === full) out[o].set(KV, (out[o].get(KV) ?? 0) + 1);
    }
  return out;
}

// ---- the people's deductions ----

/** Cells that one technique forces from the current state, as [cell, symbol] pairs (no cell twice). */
export function deduce(g: Grid, n: number, tier: Tech): [number, number][] {
  const forced = new Map<number, number>();
  const half = n / 2;
  const full = (1 << n) - 1;
  const done = tier === 4 ? finished(g, n) : null;
  for (const o of [0, 1] as const)
    for (let k = 0; k < n; k++) {
      const v = (i: number) => g[at(n, o, k, i)];
      if (tier === 1) {
        for (let i = 0; i < n; i++) {
          if (v(i) >= 0) continue;
          let f = -1;
          if (i >= 2 && v(i - 1) >= 0 && v(i - 1) === v(i - 2)) f = 1 - v(i - 1);
          else if (i + 2 < n && v(i + 1) >= 0 && v(i + 1) === v(i + 2)) f = 1 - v(i + 1);
          else if (i >= 1 && i + 1 < n && v(i - 1) >= 0 && v(i - 1) === v(i + 1)) f = 1 - v(i - 1);
          if (f >= 0) forced.set(at(n, o, k, i), f);
        }
      } else if (tier === 2) {
        let ones = 0, zeros = 0;
        for (let i = 0; i < n; i++) {
          if (v(i) === 1) ones++;
          else if (v(i) === 0) zeros++;
        }
        if (ones + zeros === n) continue;
        const f = ones === half ? 0 : zeros === half ? 1 : -1;
        if (f >= 0) for (let i = 0; i < n; i++) if (v(i) < 0) forced.set(at(n, o, k, i), f);
      } else {
        read(g, n, o, k);
        if (KM === full) continue;
        let and = full, or = 0, any = false;
        for (const p of table(n).list) {
          if ((p & KM) !== KV) continue;
          if (done && done[o].has(p)) continue;
          and &= p;
          or |= p;
          any = true;
        }
        if (!any) continue;
        for (let i = 0; i < n; i++) {
          if (KM & (1 << i)) continue;
          if ((and >> i) & 1) forced.set(at(n, o, k, i), 1);
          else if (!((or >> i) & 1)) forced.set(at(n, o, k, i), 0);
        }
      }
    }
  return [...forced].sort((a, b) => a[0] - b[0]);
}

export interface Rating {
  /** Dearest technique used (0 if nothing was empty). */
  tech: number;
  solved: boolean;
  grid: Grid;
}

/** Solves like a person: always the cheapest technique that finds something, never guessing, none above `cap`. */
export function rate(grid: Grid, n: number, cap: Tech = 4): Rating {
  const g = grid.slice();
  let tech = 0;
  for (;;) {
    if (!g.includes(EMPTY)) return { tech, solved: true, grid: g };
    let moved = false;
    for (let tier = 1 as Tech; tier <= cap; tier++) {
      const ds = deduce(g, n, tier);
      if (!ds.length) continue;
      for (const [c, v] of ds) g[c] = v;
      tech = Math.max(tech, tier);
      moved = true;
      break;
    }
    if (!moved) return { tech, solved: false, grid: g };
  }
}

// ---- the exhaustive solver ----

/**
 * Propagates every consequence of the rules over single lines until nothing changes (what a person gets from techniques 1-4
 * combined). False if some line has no way left to be completed or two finished lines are equal.
 */
function fixpoint(g: Grid, n: number): boolean {
  const { list, set } = table(n);
  const full = (1 << n) - 1;
  for (let changed = true; changed; ) {
    changed = false;
    const done = finished(g, n);
    for (const o of [0, 1] as const)
      for (let k = 0; k < n; k++) {
        read(g, n, o, k);
        if (KM === full) {
          if (!set.has(KV) || done[o].get(KV)! > 1) return false;
          continue;
        }
        const km = KM, kv = KV;
        let and = full, or = 0, any = false;
        for (const p of list) {
          if ((p & km) !== kv || done[o].has(p)) continue;
          and &= p;
          or |= p;
          any = true;
        }
        if (!any) return false;
        for (let i = 0; i < n; i++) {
          if (km & (1 << i)) continue;
          if ((and >> i) & 1) g[at(n, o, k, i)] = 1;
          else if (!((or >> i) & 1)) g[at(n, o, k, i)] = 0;
          else continue;
          changed = true;
        }
      }
  }
  return true;
}

/** Up to `limit` complete solutions (all three rules), by propagation plus branching on the emptiest row. */
export function solutions(grid: Grid, n: number, limit = 2): Grid[] {
  const out: Grid[] = [];
  const dfs = (g: Grid) => {
    if (out.length >= limit || !fixpoint(g, n)) return;
    let row = -1, fewest = n + 1;
    for (let r = 0; r < n; r++) {
      let e = 0;
      for (let i = 0; i < n; i++) if (g[r * n + i] < 0) e++;
      if (e > 0 && e < fewest) {
        fewest = e;
        row = r;
      }
    }
    if (row < 0) {
      out.push(g);
      return;
    }
    let cell = row * n;
    while (g[cell] >= 0) cell++;
    for (const v of [0, 1]) {
      const h = g.slice();
      h[cell] = v;
      dfs(h);
    }
  };
  dfs(grid.slice());
  return out;
}

export const countSolutions = (grid: Grid, n: number, limit = 2) => solutions(grid, n, limit).length;

// ---- rules as the player sees them ----

/** Cells that break a rule right now: runs of three or more, a symbol over its half of a line, finished lines equal to each other. */
export function conflicts(g: Grid, n: number): Uint8Array {
  const bad = new Uint8Array(n * n);
  for (const o of [0, 1] as const) {
    const lines: number[] = [];
    for (let k = 0; k < n; k++) {
      let ones = 0, zeros = 0;
      for (let i = 0; i < n; i++) {
        const v = g[at(n, o, k, i)];
        if (v === 1) ones++;
        else if (v === 0) zeros++;
      }
      for (let i = 0; i < n; ) {
        const v = g[at(n, o, k, i)];
        let j = i + 1;
        if (v >= 0) {
          while (j < n && g[at(n, o, k, j)] === v) j++;
          if (j - i >= 3) for (let x = i; x < j; x++) bad[at(n, o, k, x)] = 1;
          if ((v === 1 ? ones : zeros) > n / 2) for (let x = i; x < j; x++) bad[at(n, o, k, x)] = 1;
        }
        i = j;
      }
      read(g, n, o, k);
      lines.push(KM === (1 << n) - 1 ? KV : -1);
    }
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        if (lines[a] >= 0 && lines[a] === lines[b]) for (let i = 0; i < n; i++) bad[at(n, o, a, i)] = bad[at(n, o, b, i)] = 1;
  }
  return bad;
}

export const isSolved = (g: Grid, n: number) => !g.includes(EMPTY) && !conflicts(g, n).includes(1);

/** The cell a hint fills: the first thing a person could deduce from the correct cells on the board (wrong cells count as empty). */
export function hintCell(current: Grid, solution: Grid, n: number): number {
  const known = current.map((v, i) => (v === solution[i] ? v : EMPTY));
  for (let tier = 1 as Tech; tier <= 4; tier++) {
    const ds = deduce(known, n, tier);
    if (ds.length) return ds[0][0];
  }
  return current.findIndex((v, i) => v !== solution[i]);
}

// ---- generator ----

/** A random complete grid obeying all three rules: rows are picked from the pattern table and checked against the columns. */
export function randomSolution(n: number, rng: Rng = Math.random): Grid {
  const pats = patterns(n);
  const rows: number[] = [];
  const ones = new Array<number>(n).fill(0);
  const dfs = (r: number): boolean => {
    if (r === n) {
      const cols = new Set<number>();
      for (let c = 0; c < n; c++) {
        let m = 0;
        for (let i = 0; i < n; i++) m |= ((rows[i] >> c) & 1) << i;
        cols.add(m);
      }
      return cols.size === n;
    }
    for (const p of shuffle(pats, rng)) {
      if (rows.includes(p)) continue;
      let ok = true;
      for (let c = 0; c < n && ok; c++) {
        const b = (p >> c) & 1;
        if (ones[c] + b > n / 2 || r + 1 - ones[c] - b > n / 2) ok = false;
        else if (r >= 2) {
          const x = (rows[r - 1] >> c) & 1;
          if (x === b && x === ((rows[r - 2] >> c) & 1)) ok = false;
        }
      }
      if (!ok) continue;
      rows.push(p);
      for (let c = 0; c < n; c++) ones[c] += (p >> c) & 1;
      if (dfs(r + 1)) return true;
      rows.pop();
      for (let c = 0; c < n; c++) ones[c] -= (p >> c) & 1;
    }
    return false;
  };
  dfs(0);
  const g = new Int8Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) g[r * n + c] = (rows[r] >> c) & 1;
  return g;
}

export interface Puzzle {
  n: number;
  /** The unique solution. */
  solution: Grid;
  /** The board to start from (givens only). */
  grid: Grid;
  /** Dearest technique the solution needs. */
  tech: number;
}

export const givenCount = (g: Grid) => g.reduce((s, v) => s + (v >= 0 ? 1 : 0), 0);
export const openCount = (g: Grid) => g.length - givenCount(g);

/** Empties cells in random order for as long as a person could still solve the rest with techniques up to `cfg.maxTech`. */
function carve(cfg: BineroLevel, solution: Grid, rng: Rng): Puzzle {
  const g = solution.slice();
  let left = g.length;
  for (const c of shuffle(Array.from({ length: g.length }, (_, i) => i), rng)) {
    if (left <= cfg.givens) break;
    const keep = g[c];
    g[c] = EMPTY;
    if (rate(g, cfg.n, cfg.maxTech).solved) left--;
    else g[c] = keep;
  }
  return { n: cfg.n, solution, grid: g, tech: rate(g, cfg.n).tech };
}

const ATTEMPTS = 24;

/** A puzzle for the level with exactly one solution. Retries until the givens and the dearest technique fit; the best attempt is used otherwise. */
export function generate(cfg: BineroLevel, rng: Rng = Math.random): Puzzle {
  let best: Puzzle | null = null;
  const rank = (p: Puzzle) => (p.tech >= cfg.needTech ? 0 : 1000) + givenCount(p.grid);
  for (let a = 0; a < ATTEMPTS; a++) {
    const p = carve(cfg, randomSolution(cfg.n, rng), rng);
    if (countSolutions(p.grid, cfg.n) !== 1) continue;
    if (!best || rank(p) < rank(best)) best = p;
    if (p.tech >= cfg.needTech && givenCount(p.grid) <= cfg.givens) break;
  }
  if (!best) throw new Error("binero: no puzzle generated");
  return best;
}

// ---- text form (tests, debugging) ----

/** Rows of "0" / "1" / "." to a grid. */
export function parse(rows: string[]): Grid {
  return Int8Array.from(rows.join("").split("").map(ch => (ch === "." ? EMPTY : Number(ch))));
}

export const format = (g: Grid, n: number): string[] =>
  Array.from({ length: n }, (_, r) => Array.from(g.slice(r * n, r * n + n), v => (v < 0 ? "." : String(v))).join(""));

// ---- scoring ----

const bandPace: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.2, adult: 1 };

/** Seconds for an unhurried solve: a look over the board plus about two seconds per empty cell (tap and think), rising with the level's depth of reasoning. */
export function parSeconds(level: number, open: number, band: Band): number {
  return (5 + open * (1.9 + 0.2 * level)) * bandPace[band];
}

/** 1 for no mistakes; each costs more on a small board (a wrong cell out of 7 hurts, out of 100 hardly). */
export const mistakeFactor = (mistakes: number, open: number) => 1 / (1 + mistakes / (3 + open / 12));

/** 1 up to par, falling to 0.5 at three times par and staying there. */
export const timeFactor = (par: number, seconds: number) => (seconds <= par ? 1 : Math.max(0.5, 1 - (0.25 * (seconds - par)) / par));

export const runScore = (par: number, seconds: number, mistakes: number, open: number) => timeFactor(par, seconds) * mistakeFactor(mistakes, open);

/** One or two hints cap the result at two stars, more than that at one. */
export const hintCap = (hints: number): Stars => (hints === 0 ? 3 : hints <= 2 ? 2 : 1);

export function starsForRun(par: number, seconds: number, mistakes: number, open: number, hints: number): Stars {
  return Math.min(starsFor(runScore(par, seconds, mistakes, open)), hintCap(hints)) as Stars;
}
