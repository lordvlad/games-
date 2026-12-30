import { expect, test } from "bun:test";
import { BANDS } from "../src/core/types";
import { build, choicesFor, colOf, consistent, deduce, deducible, fillOrder, generate, idx, LEVELS, parSeconds, rowOf, rule, runScore, starsForRun, type Kind, type PyramidLevel, type Puzzle } from "../src/games/pyramid/logic";

/** Small seeded generator so a failing puzzle can be reproduced. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEEDS = 30;
function* puzzles(seeds = SEEDS) {
  for (const cfg of LEVELS) for (let s = 1; s <= seeds; s++) yield { cfg, s, p: generate(cfg, seeded(s * 7919 + cfg.level)) };
}
const shown = (p: Puzzle) => p.solution.map((v, i) => (p.given[i] ? v : null));

/**
 * Independent solver: every pyramid is fixed by its bottom row, so try all bottom rows with values 0..R (depth first, a given
 * brick is checked as soon as the leaves under it are chosen) and count the ones that reproduce every given brick. Stops at 2.
 */
function countSolutions(kind: Kind, h: number, values: readonly (number | null)[], R: number): number {
  const bottom: number[] = [];
  let found = 0;
  // Given bricks complete once leaf k is placed: brick (r, c) rests on leaves c .. c + h - 1 - r.
  const checks: number[][] = Array.from({ length: h }, () => []);
  for (let i = 0; i < values.length; i++) if (values[i] !== null) checks[colOf(i) + h - 1 - rowOf(i)].push(i);
  const ok = (k: number) => {
    for (const i of checks[k]) {
      const r = rowOf(i), c = colOf(i);
      let row = bottom.slice(c, c + h - r);
      while (row.length > 1) row = row.slice(1).map((v, j) => rule(kind, row[j], v));
      if (row[0] !== values[i]) return false;
    }
    return true;
  };
  const go = (k: number) => {
    if (found >= 2) return;
    if (k === h) {
      found++;
      return;
    }
    for (let v = 0; v <= R; v++) {
      bottom[k] = v;
      if (ok(k)) go(k + 1);
    }
    bottom.length = k;
  };
  go(0);
  return found;
}

/** Rank of the givens as linear forms in the bottom row (sum pyramids only; Gaussian elimination with a tolerance for rounding). */
function givenRank(h: number, given: boolean[]): number {
  const binom = (n: number, k: number): number => (k < 0 || k > n ? 0 : k === 0 || k === n ? 1 : binom(n - 1, k - 1) + binom(n - 1, k));
  const rows: number[][] = [];
  for (let i = 0; i < given.length; i++) {
    if (!given[i]) continue;
    const r = rowOf(i), c = colOf(i);
    rows.push(Array.from({ length: h }, (_, x) => binom(h - 1 - r, x - c)));
  }
  let rank = 0;
  for (let col = 0; col < h && rank < rows.length; col++) {
    const piv = rows.findIndex((row, i) => i >= rank && Math.abs(row[col]) > 1e-9);
    if (piv < 0) continue;
    [rows[rank], rows[piv]] = [rows[piv], rows[rank]];
    for (let i = rank + 1; i < rows.length; i++) {
      const f = rows[i][col] / rows[rank][col];
      for (let x = col; x < h; x++) rows[i][x] -= f * rows[rank][x];
    }
    rank++;
  }
  return rank;
}

test("ten levels; the first is gentle for a five year old and the last asks the most", () => {
  expect(LEVELS.length).toBe(10);
  const [first] = LEVELS;
  expect(first.kind).toBe("sum");
  expect(first.height).toBe(3);
  expect(first.max).toBeLessThanOrEqual(10);
  expect(first.choices).toBe(true);
  expect(LEVELS.every((l, i) => l.level === i + 1)).toBe(true);
  // Typing starts after the picking levels; every kind of pyramid appears.
  expect(LEVELS.filter(l => l.choices).map(l => l.level)).toEqual([1, 2]);
  expect(new Set(LEVELS.map(l => l.kind))).toEqual(new Set(["sum", "diff", "prod"]));
  // Digits on the keypad match the largest brick.
  expect(LEVELS[9].max).toBe(999);
  expect(LEVELS[9].height).toBe(6);
});

test("difficulty rises: sum levels take longer and longer, the variants sit above level 4, level 10 asks the most", () => {
  const pars = LEVELS.map(cfg => {
    const blanks = Array.from({ length: SEEDS }, (_, s) => generate(cfg, seeded(s + 1)).blanks);
    return parSeconds(cfg, blanks.reduce((a, b) => a + b, 0) / SEEDS, "adult");
  });
  for (let i = 1; i < 6; i++) expect(pars[i]).toBeGreaterThanOrEqual(pars[i - 1]);
  for (const i of [6, 7, 8]) {
    expect(LEVELS[i].kind).not.toBe("sum");
    expect(pars[i]).toBeGreaterThan(pars[3]);
  }
  expect(pars[9]).toBe(Math.max(...pars));
  expect(pars[9]).toBeGreaterThan(pars[0] * 4);
});

test("every puzzle at every level obeys the rule, stays in range and has as many blanks as the level asks", () => {
  for (const { cfg, s, p } of puzzles()) {
    const where = `level ${cfg.level} seed ${s}`;
    const n = (cfg.height * (cfg.height + 1)) / 2;
    expect(p.solution.length, where).toBe(n);
    expect(p.kind).toBe(cfg.kind);
    expect(consistent(p.kind, p.height, p.solution), where).toBe(true);
    for (let c = 0; c < cfg.height; c++) {
      const v = p.solution[idx(cfg.height - 1, c)];
      expect(v, where).toBeGreaterThanOrEqual(cfg.lo);
      expect(v, where).toBeLessThanOrEqual(cfg.hi);
    }
    for (const v of p.solution) {
      expect(Number.isInteger(v), where).toBe(true);
      expect(v, where).toBeGreaterThanOrEqual(1);
      expect(v, where).toBeLessThanOrEqual(cfg.max);
    }
    expect(p.solution[0], where).toBeGreaterThanOrEqual(cfg.top[0]);
    expect(p.blanks, where).toBe(p.given.filter(g => !g).length);
    expect(p.blanks, where).toBeGreaterThanOrEqual(cfg.blanks[0]);
    expect(p.blanks, where).toBeLessThanOrEqual(cfg.blanks[1]);
    expect(fillOrder(p).sort((a, b) => a - b), where).toEqual(p.given.flatMap((g, i) => (g ? [] : [i])));
  }
});

test("every blank can be worked out by the rule and the solution is the one hidden", () => {
  for (const { cfg, s, p } of puzzles()) {
    const where = `level ${cfg.level} seed ${s}`;
    expect(deducible(p.kind, p.height, shown(p)), where).toBe(true);
    const D = deduce(p.kind, p.height, shown(p))!;
    expect(D.map(d => d![0]), where).toEqual(p.solution);
  }
});

test("sum pyramids: the shown bricks pin down all bottom bricks (full rank), so the solution is unique over the real numbers too", () => {
  for (const { cfg, s, p } of puzzles()) {
    if (cfg.kind !== "sum") continue;
    expect(givenRank(p.height, p.given), `level ${cfg.level} seed ${s}`).toBe(p.height);
  }
});

test("an independent search over bottom rows finds exactly one pyramid for the shown bricks", () => {
  // Alternative solutions may use larger numbers than the level draws, so search well beyond the level's range.
  const reach: Record<number, number> = { 1: 20, 2: 40, 3: 24, 4: 30, 5: 24, 6: 0, 7: 70, 8: 30, 9: 60, 10: 0 };
  const seeds: Record<number, number> = { 1: 20, 2: 20, 3: 10, 4: 6, 5: 2, 6: 0, 7: 8, 8: 6, 9: 2, 10: 0 };
  for (const cfg of LEVELS) {
    for (let s = 1; s <= seeds[cfg.level]; s++) {
      const p = generate(cfg, seeded(s * 31 + cfg.level));
      expect(countSolutions(p.kind, p.height, shown(p), reach[cfg.level]), `level ${cfg.level} seed ${s}`).toBe(1);
    }
  }
});

test("deduction is sound: whenever it says a puzzle is determined, a brute force agrees (random givings on small pyramids)", () => {
  const rng = seeded(99);
  const cases: [Kind, number, number][] = [["sum", 3, 9], ["sum", 4, 5], ["diff", 3, 9], ["diff", 4, 7], ["prod", 3, 5], ["prod", 4, 3]];
  let determined = 0;
  let undetermined = 0;
  for (const [kind, h, hi] of cases) {
    for (let t = 0; t < 150; t++) {
      const bottom = Array.from({ length: h }, () => 1 + Math.floor(rng() * hi));
      const sol = build(kind, bottom);
      const values = sol.map(v => (rng() < 0.55 ? v : null));
      const found = countSolutions(kind, h, values, kind === "prod" ? 3 * hi : 2 * hi + 2);
      if (deducible(kind, h, values)) {
        determined++;
        expect(found, `${kind} h${h} ${JSON.stringify(values)}`).toBe(1);
      } else undetermined++;
    }
  }
  expect(determined).toBeGreaterThan(100);
  expect(undetermined).toBeGreaterThan(100);
});

test("deduction: difference bricks need a second look, contradictions are reported", () => {
  // Apex 1 with bottom 5 and 4 around an unknown middle: m can be 3 or 4, so it is NOT determined.
  expect(deducible("diff", 3, [1, null, null, 5, null, 4])).toBe(false);
  expect(countSolutions("diff", 3, [1, null, null, 5, null, 4], 20)).toBe(2);
  // Left brick of row 2 (2) given: |5 - m| = 2 allows m = 3 and m = 7 and both fit the apex, so still two solutions.
  expect(deducible("diff", 3, [1, 2, null, 5, null, 4])).toBe(false);
  expect(countSolutions("diff", 3, [1, 2, null, 5, null, 4], 20)).toBe(2);
  // Give the right brick of row 2 as well: |m - 4| = 1 allows 3 or 5, so m = 3.
  expect(deducible("diff", 3, [1, 2, 1, 5, null, 4])).toBe(true);
  expect(deduce("diff", 3, [1, 2, 1, 5, null, 4])!.map(d => d![0])).toEqual([1, 2, 1, 5, 3, 4]);
  // Sum: one brick and no support cannot be solved; a product with the wrong factor cannot be either.
  expect(deducible("sum", 2, [5, null, null])).toBe(false);
  expect(deduce("sum", 2, [5, 3, 4])).toBeUndefined();
  expect(deduce("prod", 2, [7, 2, null])).toBeUndefined();
  expect(deduce("prod", 2, [12, 3, null])!.map(d => d![0])).toEqual([12, 3, 4]);
});

test("star calculation: time against a par scaled per age band, each mistake costs 15 %, slowness alone never drops below two stars", () => {
  const cfg = LEVELS[4];
  const par = parSeconds(cfg, 8, "adult");
  expect(starsForRun(par, par * 0.5, 0)).toBe(3);
  expect(starsForRun(par, par, 0)).toBe(3);
  expect(starsForRun(par, par, 2)).toBe(3);
  expect(starsForRun(par, par * 1.3, 1)).toBe(3);
  expect(starsForRun(par, par, 3)).toBe(2);
  expect(starsForRun(par, par * 1.5, 1)).toBe(2);
  expect(starsForRun(par, par * 1.5, 0)).toBe(3);
  expect(starsForRun(par, par * 5, 0)).toBe(2);
  expect(starsForRun(par, par * 3, 2)).toBe(1);
  expect(starsForRun(par, par, 5)).toBe(1);
  expect(runScore(par, par * 3, 0)).toBe(0.5);
  for (let m = 1; m < 6; m++) expect(runScore(par, par, m)).toBeLessThan(runScore(par, par, m - 1));
  // Younger players get more time for the same puzzle.
  const pars = BANDS.map(b => parSeconds(cfg, 8, b));
  for (let i = 1; i < pars.length; i++) expect(pars[i]).toBeLessThan(pars[i - 1]);
  // More blanks, more digits, harder rules: more time.
  expect(parSeconds(cfg, 10, "kid")).toBeGreaterThan(parSeconds(cfg, 8, "kid"));
  expect(parSeconds(LEVELS[9], 12, "kid")).toBeGreaterThan(parSeconds(LEVELS[2], 12, "kid"));
  const prod: Pick<PyramidLevel, "kind" | "max" | "choices"> = { kind: "prod", max: 100, choices: false };
  expect(parSeconds(prod, 5, "adult")).toBeGreaterThan(parSeconds({ ...prod, kind: "sum" }, 5, "adult"));
});

test("the three suggested numbers include the answer, are different, positive and sorted", () => {
  const rng = seeded(5);
  for (let answer = 1; answer <= 40; answer++) {
    for (let t = 0; t < 10; t++) {
      const c = choicesFor(answer, rng);
      expect(c.length).toBe(3);
      expect(new Set(c).size).toBe(3);
      expect(c).toContain(answer);
      expect(c.every(v => v >= 1)).toBe(true);
      expect([...c].sort((a, b) => a - b)).toEqual(c);
    }
  }
});
