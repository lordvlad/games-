import { starsFor } from "../../core/adaptive";
import type { Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "pyramid";

export type Rng = () => number;

/** What a brick is made of its two supports: their sum, their (sign-free) difference or their product. */
export type Kind = "sum" | "diff" | "prod";

export interface PyramidLevel {
  level: number;
  kind: Kind;
  /** Rows. */
  height: number;
  /** Bottom row bricks are drawn from lo..hi. */
  lo: number;
  hi: number;
  /** Sum / product pyramids: the apex must lie in this range (difference pyramids never exceed `hi`). */
  top: [number, number];
  /** Largest brick that can appear (sets the number of digits the keypad takes). */
  max: number;
  /** Bricks left blank, as a range; the generator takes as many as it can without losing the single, deducible solution. */
  blanks: [number, number];
  /** Which bricks are hidden first: anywhere, the bottom row (apex stays given) or from the apex down (so the bottom row is given). */
  order: "random" | "bottomFirst" | "topFirst";
  /** Tap one of three suggested numbers instead of typing. */
  choices: boolean;
}

export const LEVELS: PyramidLevel[] = [
  { level: 1, kind: "sum", height: 3, lo: 1, hi: 3, top: [5, 10], max: 10, blanks: [3, 3], order: "topFirst", choices: true },
  { level: 2, kind: "sum", height: 3, lo: 1, hi: 9, top: [8, 20], max: 20, blanks: [3, 3], order: "random", choices: true },
  { level: 3, kind: "sum", height: 4, lo: 1, hi: 6, top: [12, 40], max: 40, blanks: [4, 5], order: "random", choices: false },
  { level: 4, kind: "sum", height: 4, lo: 2, hi: 12, top: [30, 100], max: 100, blanks: [5, 6], order: "random", choices: false },
  { level: 5, kind: "sum", height: 5, lo: 1, hi: 15, top: [50, 200], max: 200, blanks: [7, 9], order: "random", choices: false },
  { level: 6, kind: "sum", height: 5, lo: 3, hi: 35, top: [100, 300], max: 300, blanks: [8, 10], order: "bottomFirst", choices: false },
  { level: 7, kind: "diff", height: 5, lo: 1, hi: 40, top: [1, 40], max: 40, blanks: [7, 9], order: "random", choices: false },
  { level: 8, kind: "prod", height: 4, lo: 2, hi: 4, top: [100, 2500], max: 2500, blanks: [6, 8], order: "random", choices: false },
  { level: 9, kind: "diff", height: 6, lo: 1, hi: 50, top: [1, 50], max: 50, blanks: [9, 12], order: "random", choices: false },
  { level: 10, kind: "sum", height: 6, lo: 2, hi: 45, top: [300, 999], max: 999, blanks: [11, 15], order: "random", choices: false },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

// ---- the pyramid ----
// Bricks are stored row by row from the apex: row r has r + 1 bricks and brick (r, c) rests on (r + 1, c) and (r + 1, c + 1).

export const bricksIn = (height: number) => (height * (height + 1)) / 2;
export const idx = (r: number, c: number) => (r * (r + 1)) / 2 + c;
export const rowOf = (i: number) => Math.floor((Math.sqrt(8 * i + 1) - 1) / 2);
export const colOf = (i: number) => i - idx(rowOf(i), 0);

export function rule(kind: Kind, a: number, b: number): number {
  return kind === "sum" ? a + b : kind === "diff" ? Math.abs(a - b) : a * b;
}

/** The whole pyramid for a bottom row. */
export function build(kind: Kind, bottom: number[]): number[] {
  const h = bottom.length;
  const v = new Array<number>(bricksIn(h));
  for (let c = 0; c < h; c++) v[idx(h - 1, c)] = bottom[c];
  for (let r = h - 2; r >= 0; r--) for (let c = 0; c <= r; c++) v[idx(r, c)] = rule(kind, v[idx(r + 1, c)], v[idx(r + 1, c + 1)]);
  return v;
}

/** Does every brick obey the rule? */
export function consistent(kind: Kind, h: number, v: readonly number[]): boolean {
  for (let r = 0; r < h - 1; r++) for (let c = 0; c <= r; c++) if (v[idx(r, c)] !== rule(kind, v[idx(r + 1, c)], v[idx(r + 1, c + 1)])) return false;
  return true;
}

// ---- deduction ----

/** Largest candidate set worth carrying around; beyond it a brick counts as "unknown" for deduction. */
const WIDE = 64;

/** The values `o` that make rule(x, o) = p, or null if any value would do (a product with 0 = 0). Whole numbers only. */
function partner(kind: Kind, x: number, p: number): number[] | null {
  if (kind === "sum") return p >= x ? [p - x] : [];
  if (kind === "diff") return p === 0 ? [x] : x - p >= 0 ? [x + p, x - p] : [x + p];
  if (x === 0) return p === 0 ? null : [];
  return p % x === 0 ? [p / x] : [];
}

/**
 * What a player can work out step by step: starting from the given bricks, repeatedly use one rule at a time (two bricks of a
 * "supports + brick" triple known, or narrowed to a few candidates, tell the third). Returns for every brick its remaining
 * candidates (whole numbers >= 0) or null if nothing is known, or `undefined` if the givens contradict the rule.
 * Candidates are only ever removed when they are impossible, so a brick left with ONE candidate has exactly that value in
 * every solution: if all bricks end with one candidate the puzzle has a single solution and every blank is deducible.
 */
export function deduce(kind: Kind, h: number, values: readonly (number | null)[]): (number[] | null)[] | undefined {
  const D: (number[] | null)[] = values.map(v => (v === null ? null : [v]));
  let bad = false;
  const narrow = (i: number, vals: number[]): boolean => {
    const cur = D[i];
    const uniq = [...new Set(vals)];
    if (cur === null) {
      if (uniq.length > WIDE) return false;
      D[i] = uniq;
      if (!uniq.length) bad = true;
      return true;
    }
    const keep = cur.filter(x => uniq.includes(x));
    if (keep.length === cur.length) return false;
    D[i] = keep;
    if (!keep.length) bad = true;
    return true;
  };
  /** Candidates for the third brick of a triple from the other two (`x`, `p` known sets), or null if no information. */
  const viaPartner = (dx: number[], dp: number[]): number[] | null => {
    const out: number[] = [];
    for (const x of dx) for (const p of dp) {
      const o = partner(kind, x, p);
      if (o === null) return null;
      out.push(...o);
    }
    return out;
  };

  for (let changed = true; changed && !bad; ) {
    changed = false;
    for (let r = 0; r < h - 1 && !bad; r++) {
      for (let c = 0; c <= r; c++) {
        const p = idx(r, c), a = idx(r + 1, c), b = idx(r + 1, c + 1);
        if (D[a] && D[b]) {
          const out: number[] = [];
          for (const x of D[a]!) for (const y of D[b]!) out.push(rule(kind, x, y));
          changed = narrow(p, out) || changed;
        }
        if (D[p] && D[a]) {
          const o = viaPartner(D[a]!, D[p]!);
          if (o) changed = narrow(b, o) || changed;
        }
        if (D[p] && D[b]) {
          const o = viaPartner(D[b]!, D[p]!);
          if (o) changed = narrow(a, o) || changed;
        }
      }
    }
  }
  return bad ? undefined : D;
}

/** True when the givens pin down every brick by deduction alone (so the solution is unique too). */
export function deducible(kind: Kind, h: number, values: readonly (number | null)[]): boolean {
  const D = deduce(kind, h, values);
  return !!D && D.every(d => d !== null && d.length === 1);
}

// ---- generation ----

export interface Puzzle {
  kind: Kind;
  height: number;
  /** The complete pyramid. */
  solution: number[];
  /** True for the bricks shown. */
  given: boolean[];
  /** Bricks to fill in. */
  blanks: number;
}

const randInt = (lo: number, hi: number, rng: Rng) => lo + Math.floor(rng() * (hi - lo + 1));

/** A random complete pyramid for the level, or null if the draw broke a rule (apex out of range, zero in a difference pyramid ...). */
function draw(cfg: PyramidLevel, rng: Rng): number[] | null {
  const bottom = Array.from({ length: cfg.height }, () => randInt(cfg.lo, cfg.hi, rng));
  // No two neighbours alike: it would make a flat spot (and a zero in difference pyramids).
  for (let c = 1; c < bottom.length; c++) if (bottom[c] === bottom[c - 1]) return null;
  const v = build(cfg.kind, bottom);
  if (cfg.kind === "diff") return v.every(x => x >= 1) ? v : null;
  return v[0] >= cfg.top[0] && v[0] <= cfg.top[1] ? v : null;
}

/** Hides as many bricks as the level wants, one at a time, keeping only hidings that leave the puzzle deducible. */
function carve(cfg: PyramidLevel, solution: number[], rng: Rng): Puzzle {
  const n = solution.length, h = cfg.height;
  const target = randInt(cfg.blanks[0], cfg.blanks[1], rng);
  const bottom = Array.from({ length: h }, (_, c) => idx(h - 1, c));
  const rest = Array.from({ length: n }, (_, i) => i).filter(i => !bottom.includes(i));
  const order =
    cfg.order === "topFirst" ? Array.from({ length: n }, (_, i) => i)
    : cfg.order === "bottomFirst" ? [...shuffle(bottom, rng), ...shuffle(rest.filter(i => i !== 0), rng)]
    : shuffle(Array.from({ length: n }, (_, i) => i), rng);
  const given = new Array<boolean>(n).fill(true);
  let blanks = 0;
  for (const i of order) {
    if (blanks >= target) break;
    given[i] = false;
    if (deducible(cfg.kind, h, solution.map((v, j) => (given[j] ? v : null)))) blanks++;
    else given[i] = true;
  }
  return { kind: cfg.kind, height: h, solution, given, blanks };
}

/** A fresh puzzle: one solution, every blank deducible, at least `cfg.blanks[0]` blanks (more attempts if a draw cannot hide that many). */
export function generate(cfg: PyramidLevel, rng: Rng = Math.random): Puzzle {
  let best: Puzzle | null = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const sol = draw(cfg, rng);
    if (!sol) continue;
    const p = carve(cfg, sol, rng);
    if (p.blanks >= cfg.blanks[0]) return p;
    if (!best || p.blanks > best.blanks) best = p;
  }
  return best!;
}

/** Brick indices of the blanks in the order a player would naturally fill them: bottom row first, left to right, then up. */
export function fillOrder(p: Pick<Puzzle, "given" | "height">): number[] {
  const out: number[] = [];
  for (let r = p.height - 1; r >= 0; r--) for (let c = 0; c <= r; c++) if (!p.given[idx(r, c)]) out.push(idx(r, c));
  return out;
}

/** Three numbers to pick from for the youngest levels: the answer and two close wrong ones, smallest first. */
export function choicesFor(answer: number, rng: Rng = Math.random): number[] {
  const near = [-3, -2, -1, 1, 2, 3].map(k => answer + k).filter(v => v >= 1);
  return [answer, ...shuffle(near, rng).slice(0, 2)].sort((x, y) => x - y);
}

// ---- scoring ----

const bandPace: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.2, adult: 1 };
const kindWeight: Record<Kind, number> = { sum: 1, diff: 1.3, prod: 1.15 };

/** Seconds for an excellent solve: a look at the pyramid plus, per blank, working it out and entering its digits (tapping needs no digits). */
export function parSeconds(cfg: Pick<PyramidLevel, "kind" | "max" | "choices">, blanks: number, band: Band): number {
  const digits = String(cfg.max).length;
  const perBlank = (cfg.choices ? 2.6 : (1.5 + digits) * 1.15) * kindWeight[cfg.kind];
  return (3 + blanks * perBlank) * bandPace[band];
}

/** Every wrong entry costs 15 % of the score; time at par or better costs nothing, three times par halves it and that is the most time takes away. */
export function runScore(par: number, seconds: number, mistakes: number): number {
  const time = Math.min(1, Math.max(0.5, 1 - (seconds - par) / (2 * par)));
  return time * Math.pow(0.85, mistakes);
}

export function starsForRun(par: number, seconds: number, mistakes: number): Stars {
  return starsFor(runScore(par, seconds, mistakes));
}
