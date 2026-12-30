import { expect, test } from "bun:test";
import { seeded } from "../src/games/maze/logic";
import {
  conflicts, countSolutions, deduce, EMPTY, format, generate, givenCount, hintCell, hintCap, isSolved, LEVELS, mistakeFactor, openCount, parse, parSeconds, patterns, randomSolution,
  rate, solutions, starsForRun, START_LEVELS, timeFactor, type Grid,
} from "../src/games/binero/logic";

/** The three rules, written as plainly as possible and independent of the solver's pattern tables. */
function valid(g: Grid, n: number): boolean {
  if (g.includes(EMPTY)) return false;
  const lines: number[][] = [];
  for (let k = 0; k < n; k++) {
    lines.push(Array.from({ length: n }, (_, i) => g[k * n + i]));
    lines.push(Array.from({ length: n }, (_, i) => g[i * n + k]));
  }
  for (const line of lines) {
    if (line.filter(v => v === 1).length !== n / 2) return false;
    for (let i = 0; i + 2 < n; i++) if (line[i] === line[i + 1] && line[i] === line[i + 2]) return false;
  }
  const rows = lines.filter((_, i) => i % 2 === 0).map(l => l.join(""));
  const cols = lines.filter((_, i) => i % 2 === 1).map(l => l.join(""));
  return new Set(rows).size === n && new Set(cols).size === n;
}

/** Every completion of the empty cells, tried one by one. */
function bruteForce(grid: Grid, n: number): Grid[] {
  const empties = Array.from(grid, (v, i) => (v < 0 ? i : -1)).filter(i => i >= 0);
  const out: Grid[] = [];
  for (let m = 0; m < 1 << empties.length; m++) {
    const g = grid.slice();
    empties.forEach((c, i) => (g[c] = (m >> i) & 1));
    if (valid(g, n)) out.push(g);
  }
  return out;
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const MANY = Array.from({ length: 30 }, (_, i) => i + 1);
const same = (a: Grid, b: Grid) => a.length === b.length && a.every((v, i) => v === b[i]);

test("line patterns: balanced, never three alike (14, 34, 84, 208 ways for 6, 8, 10, 12)", () => {
  expect([4, 6, 8, 10, 12].map(n => patterns(n).length)).toEqual([6, 14, 34, 84, 208]);
  for (const n of [4, 6, 8]) {
    for (let p = 0; p < 1 << n; p++) {
      const bits = Array.from({ length: n }, (_, i) => (p >> i) & 1);
      const ok = bits.filter(Boolean).length === n / 2 && bits.every((b, i) => i < 2 || !(b === bits[i - 1] && b === bits[i - 2]));
      expect(patterns(n).includes(p)).toBe(ok);
    }
  }
});

test("level table: ten levels, sizes 4-4-6-6-8-8-10-10-12-12, fewer givens and dearer techniques as they rise", () => {
  expect(LEVELS.length).toBe(10);
  expect(LEVELS.map(l => l.n)).toEqual([4, 4, 6, 6, 8, 8, 10, 10, 12, 12]);
  for (const l of LEVELS) {
    expect(l.givens).toBeLessThan(l.n * l.n);
    expect(l.needTech).toBeLessThanOrEqual(l.maxTech);
  }
  for (let i = 1; i < LEVELS.length; i++) {
    const a = LEVELS[i - 1], b = LEVELS[i];
    // The number of empty cells (what has to be worked out) rises every level, as does the technique the level may demand.
    expect(b.n * b.n - b.givens).toBeGreaterThan(a.n * a.n - a.givens);
    expect(b.n).toBeGreaterThanOrEqual(a.n);
    expect(b.maxTech).toBeGreaterThanOrEqual(a.maxTech);
    expect(b.needTech).toBeGreaterThanOrEqual(a.needTech);
    // Within one size the share of givens falls.
    if (a.n === b.n) expect(b.givens).toBeLessThan(a.givens);
  }
  expect(LEVELS[0].maxTech).toBe(1);
  expect(LEVELS[0].n).toBe(4);
  expect(LEVELS.slice(0, 2).every(l => l.marks)).toBe(true);
  expect(LEVELS[9].marks).toBe(false);
  for (const lv of Object.values(START_LEVELS)) expect(lv >= 1 && lv <= LEVELS.length).toBe(true);
  expect(START_LEVELS.tiny).toBe(1);
});

test("solver agrees with brute force on random 4x4 and 6x6 boards", () => {
  const rng = seeded(11);
  for (const [n, empties, runs] of [[4, 12, 40], [6, 15, 12]] as const) {
    for (let r = 0; r < runs; r++) {
      const full = randomSolution(n, rng);
      const g = full.slice();
      const cells = Array.from({ length: n * n }, (_, i) => i).sort(() => rng() - 0.5).slice(0, empties);
      for (const c of cells) g[c] = EMPTY;
      const all = bruteForce(g, n);
      expect(all.length).toBeGreaterThanOrEqual(1);
      const found = solutions(g, n, 1000);
      expect(found.length).toBe(all.length);
      for (const s of found) expect(all.some(a => same(a, s))).toBe(true);
      expect(countSolutions(g, n)).toBe(Math.min(2, all.length));
    }
  }
});

test("solver on known boards: empty and nearly empty 4x4, a contradiction, a finished board", () => {
  const empty = new Int8Array(16).fill(EMPTY);
  const total = bruteForce(empty, 4).length;
  expect(total).toBeGreaterThan(2);
  expect(solutions(empty, 4, 10000).length).toBe(total);
  // Three dark discs in a row: no solution.
  expect(countSolutions(parse(["000.", "....", "....", "...."]), 4)).toBe(0);
  // A single given leaves many solutions; the counter stops at the limit.
  expect(countSolutions(parse(["0...", "....", "....", "...."]), 4)).toBe(2);
  // A fully given valid board has exactly itself as solution.
  const done = parse(["0011", "1100", "0101", "1010"]);
  expect(valid(done, 4)).toBe(true);
  expect(format(solutions(done, 4)[0], 4)).toEqual(["0011", "1100", "0101", "1010"]);
  // Two equal rows given: contradicts the uniqueness rule.
  expect(countSolutions(parse(["0101", "0101", "....", "...."]), 4)).toBe(0);
});

test("technique 1-4 each find what they should, and only that", () => {
  const at = (r: number, c: number, n: number) => r * n + c;
  // 1: a closed pair and a gap.
  const t1 = parse([".00.", "0.0.", "....", "...."]);
  const d1 = deduce(t1, 4, 1);
  expect(d1).toContainEqual([at(0, 0, 4), 1]);
  expect(d1).toContainEqual([at(0, 3, 4), 1]);
  expect(d1).toContainEqual([at(1, 1, 4), 1]);
  // 2: half of the dark discs placed, the rest of the line is light.
  const t2 = parse(["0.0.", "....", "....", "...."]);
  expect(deduce(t2, 4, 1).map(([c]) => c)).toContain(at(0, 1, 4));
  const t2b = parse(["0..0", "....", "....", "...."]);
  expect(deduce(t2b, 4, 1).filter(([c]) => c < 4)).toEqual([]);
  expect(deduce(t2b, 4, 2).filter(([c]) => c < 4)).toEqual([[1, 1], [2, 1]]);
  // 3: one 0 and two 1s are left for the three open cells on the left; "011" would make a triple with the 1 next to it, so the first is a 1.
  const t3 = parse(["...10100", "........", "........", "........", "........", "........", "........", "........"]);
  expect(deduce(t3, 8, 1).filter(([c]) => c < 8)).toEqual([]);
  expect(deduce(t3, 8, 2).filter(([c]) => c < 8)).toEqual([]);
  expect(deduce(t3, 8, 3).filter(([c]) => c < 8)).toEqual([[0, 1]]);
  // 4: row 0 is finished; row 1 would copy it, so its last two cells must be the other way round.
  const t4 = parse(["011010", "0110..", "......", "......", "......", "......"]);
  const d3 = deduce(t4, 6, 3).map(([c]) => c);
  expect(d3).not.toContain(at(1, 4, 6));
  expect(d3).not.toContain(at(1, 5, 6));
  const d4 = deduce(t4, 6, 4);
  expect(d4).toContainEqual([at(1, 4, 6), 0]);
  expect(d4).toContainEqual([at(1, 5, 6), 1]);
});

test("solution generator: every grid obeys all three rules", () => {
  for (const n of [4, 6, 8, 10, 12]) for (const s of SEEDS) expect(valid(randomSolution(n, seeded(s * 31 + n)), n)).toBe(true);
});

test("every level: unique solution, givens and size as planned, solvable by people within the level's techniques", () => {
  for (const cfg of LEVELS) {
    for (const s of MANY) {
      const p = generate(cfg, seeded(s * 1009 + cfg.level));
      const n = cfg.n;
      expect(p.n).toBe(n);
      expect(p.grid.length).toBe(n * n);
      // The solution obeys the three rules and agrees with every given.
      expect(valid(p.solution, n)).toBe(true);
      p.grid.forEach((v, i) => v >= 0 && expect(v).toBe(p.solution[i]));
      // Exactly one solution (counting up to two), and it is the stored one.
      const all = solutions(p.grid, n, 2);
      expect(all.length).toBe(1);
      expect(same(all[0], p.solution)).toBe(true);
      // Givens reach the target, empties exist.
      expect(givenCount(p.grid)).toBeLessThanOrEqual(cfg.givens);
      expect(openCount(p.grid)).toBeGreaterThan(0);
      // A person solves it without guessing, with nothing dearer than the level allows, and needs at least the level's floor.
      const r = rate(p.grid, n);
      expect(r.solved).toBe(true);
      expect(same(r.grid, p.solution)).toBe(true);
      expect(r.tech).toBe(p.tech);
      expect(p.tech).toBeLessThanOrEqual(cfg.maxTech);
      expect(p.tech).toBeGreaterThanOrEqual(cfg.needTech);
    }
  }
}, 60_000);

test("level 1 needs only the three-in-a-row deduction", () => {
  for (const s of SEEDS) {
    const p = generate(LEVELS[0], seeded(s));
    expect(rate(p.grid, 4, 1).solved).toBe(true);
  }
});

test("the technique cap is real: capped solvers get stuck on harder boards", () => {
  const hard = generate(LEVELS[9], seeded(5));
  expect(hard.tech).toBe(4);
  expect(rate(hard.grid, 12, 3).solved).toBe(false);
  expect(rate(hard.grid, 12, 4).solved).toBe(true);
});

test("seeded generation repeats", () => {
  expect(format(generate(LEVELS[5], seeded(9)).grid, 8)).toEqual(format(generate(LEVELS[5], seeded(9)).grid, 8));
});

test("conflicts mark triples, too many of a symbol and equal finished lines, and nothing else", () => {
  const n = 4;
  const none = parse(["01..", "....", "..10", "...."]);
  expect(conflicts(none, n).includes(1)).toBe(false);
  // Three in a row (row 0 cells 0-2) - and nothing outside the run.
  const triple = conflicts(parse(["111.", "....", "....", "...."]), n);
  expect([...triple].map((v, i) => (v ? i : -1)).filter(i => i >= 0)).toEqual([0, 1, 2]);
  // Column triple.
  const col = conflicts(parse(["0...", "0...", "0...", "...."]), n);
  expect([...col].map((v, i) => (v ? i : -1)).filter(i => i >= 0)).toEqual([0, 4, 8]);
  // Too many: three dark discs in a 4-wide row though not adjacent; the light disc in that row is not marked.
  const over = conflicts(parse(["0010", "....", "....", "...."]), n);
  expect([...over].map((v, i) => (v ? i : -1)).filter(i => i >= 0)).toEqual([0, 1, 3]);
  // Equal finished rows.
  const dup = conflicts(parse(["0101", "0101", "....", "...."]), n);
  expect([...dup].map((v, i) => (v ? i : -1)).filter(i => i >= 0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  // Rows are only compared with rows and columns with columns: row 2 and column 0 of this valid board are both 0101.
  expect(conflicts(parse(["0011", "1100", "0101", "1010"]), n).includes(1)).toBe(false);
});

test("a finished board is solved exactly when it is the solution", () => {
  for (const cfg of [LEVELS[1], LEVELS[3], LEVELS[7]]) {
    const p = generate(cfg, seeded(3));
    expect(isSolved(p.solution, cfg.n)).toBe(true);
    expect(isSolved(p.grid, cfg.n)).toBe(false);
    const wrong = p.solution.slice();
    const c = p.grid.findIndex(v => v < 0);
    wrong[c] = 1 - wrong[c];
    expect(isSolved(wrong, cfg.n)).toBe(false);
  }
});

test("hints walk a player to the solution: always an open or wrong cell, always right, one deduction at a time", () => {
  for (const cfg of [LEVELS[0], LEVELS[3], LEVELS[6], LEVELS[9]]) {
    const p = generate(cfg, seeded(4));
    let g = p.grid.slice();
    // A wrong cell the player placed does not derail the hint.
    const wrongCell = g.findIndex(v => v < 0);
    g[wrongCell] = 1 - p.solution[wrongCell];
    let steps = 0;
    while (!same(g, p.solution)) {
      const c = hintCell(g, p.solution, cfg.n);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(p.grid[c]).toBe(EMPTY);
      expect(g[c] !== p.solution[c]).toBe(true);
      g[c] = p.solution[c];
      expect(++steps).toBeLessThanOrEqual(openCount(p.grid));
    }
  }
});

test("scoring: par grows with size, level and slower age bands; mistakes weigh more on small boards; hints cap stars", () => {
  expect(parSeconds(5, 40, "tiny")).toBeGreaterThan(parSeconds(5, 40, "kid"));
  expect(parSeconds(5, 40, "kid")).toBeGreaterThan(parSeconds(5, 40, "teen"));
  expect(parSeconds(5, 40, "teen")).toBeGreaterThan(parSeconds(5, 40, "adult"));
  expect(parSeconds(5, 80, "adult")).toBeGreaterThan(parSeconds(5, 40, "adult"));
  expect(parSeconds(9, 40, "adult")).toBeGreaterThan(parSeconds(5, 40, "adult"));
  expect(mistakeFactor(0, 10)).toBe(1);
  expect(mistakeFactor(1, 10)).toBeLessThan(mistakeFactor(1, 100));
  expect(timeFactor(60, 60)).toBe(1);
  expect(timeFactor(60, 180)).toBe(0.5);
  expect(timeFactor(60, 1e6)).toBe(0.5);
  const par = parSeconds(5, 40, "adult");
  expect(starsForRun(par, par * 0.8, 0, 40, 0)).toBe(3);
  expect(starsForRun(par, par * 0.8, 1, 40, 0)).toBe(3);
  expect(starsForRun(par, par * 0.8, 9, 40, 0)).toBe(1);
  expect(starsForRun(par, par * 3, 0, 40, 0)).toBe(2);
  expect(starsForRun(par, par * 0.8, 0, 40, 1)).toBe(2);
  expect(starsForRun(par, par * 0.8, 0, 40, 3)).toBe(1);
  expect([0, 1, 2, 3, 9].map(hintCap)).toEqual([3, 2, 2, 1, 1]);
  // More mistakes never earn more stars.
  let last = 3;
  for (let m = 0; m < 30; m++) {
    const s = starsForRun(par, par, m, 40, 0);
    expect(s).toBeLessThanOrEqual(last);
    last = s;
  }
});

test("scoring: one slip at a normal pace keeps three stars on every board size, and a clean slow solve never drops to one", () => {
  for (const [level, open] of [[1, 7], [3, 20], [7, 66], [10, 110]] as const) {
    const par = parSeconds(level, open, "adult");
    expect(starsForRun(par, par * 1.2, 1, open, 0), `level ${level}`).toBe(3);
    expect(starsForRun(par, par * 4, 0, open, 0), `level ${level}`).toBe(2);
  }
});
