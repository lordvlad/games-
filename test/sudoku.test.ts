import { expect, test } from "bun:test";
import { seeded } from "../src/games/maze/logic";
import { boxOf, clashes, colOf, countSolutions, emptyCount, freeDigits, generate, hintCap, LEVELS, parSeconds, rate, rowOf, runScore, solve, SPECS, starsForRun, useDots, type Puzzle, type Spec } from "../src/games/sudoku/logic";

const digits = (s: string) => Array.from(s, ch => (ch === "." ? 0 : Number(ch)));

// The Wikipedia example puzzle and its solution.
const WIKI = digits("53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79");
const WIKI_SOLUTION = digits("534678912672195348198342567859761423426853791713924856961537284287419635345286179");

/** Every row, column and box holds each symbol exactly once. */
function isValid(spec: Spec, grid: number[]) {
  const seen = new Map<string, Set<number>>();
  grid.forEach((v, c) => {
    if (v < 1 || v > spec.n) return false;
    for (const key of [`r${rowOf(spec, c)}`, `c${colOf(spec, c)}`, `b${boxOf(spec, c)}`]) {
      const set = seen.get(key) ?? new Set();
      if (set.has(v)) return false;
      set.add(v);
      seen.set(key, set);
    }
  });
  return grid.every(v => v >= 1 && v <= spec.n) && [...seen.values()].every(s => s.size === spec.n);
}

/** Puzzles per level: the top levels are slower to generate, so fewer. */
const seedsFor = (level: number) => (level <= 8 ? 60 : level === 9 ? 25 : 10);

function* puzzles(levels = LEVELS.map(l => l.level)) {
  for (const level of levels) for (let i = 0; i < seedsFor(level); i++) yield { level, p: generate(level, seeded(level * 1000 + i)) };
}

test("the exact solver finds the known solution and counts solutions", () => {
  expect(solve(SPECS[9], WIKI)).toEqual(WIKI_SOLUTION);
  expect(countSolutions(SPECS[9], WIKI)).toBe(1);
  // Clearing a whole band leaves many grids; an empty grid has many; clashing clues have none.
  const band = WIKI_SOLUTION.map((v, c) => (c < 27 ? 0 : v));
  expect(countSolutions(SPECS[9], band)).toBe(2);
  expect(countSolutions(SPECS[9], new Array(81).fill(0))).toBe(2);
  expect(countSolutions(SPECS[4], new Array(16).fill(0), 5)).toBe(5);
  const clash = WIKI.slice();
  clash[2] = 5; // a second 5 in the first row
  expect(countSolutions(SPECS[9], clash)).toBe(0);
  // A cell with no digit left is unsolvable too: the top-right box already shows 3 and 4 and the row 1 and 2.
  expect(countSolutions(SPECS[4], digits("12....34........"))).toBe(0);
  // Smaller grids (2x2 and 2x3 boxes): a cleared last row has exactly one way back.
  expect(solve(SPECS[4], digits("123434122143...."))).toEqual(digits("1234341221434321"));
  expect(solve(SPECS[6], digits("123456456123231564564231312645......"))).toEqual(digits("123456456123231564564231312645645312"));
  expect(countSolutions(SPECS[6], digits("123456456123231564564231312645......"))).toBe(1);
});

test("helpers: peers, free digits and clashes", () => {
  const s = SPECS[9];
  // Cell 2 (row 0, column 2) sees 5 3 7 in its row, 8 in its column and 5 3 6 9 8 in its box: 1, 2 and 4 are left.
  expect(freeDigits(s, WIKI, 2)).toBe(0b1011);
  expect(clashes(s, WIKI, 2, 5).sort((a, b) => a - b)).toEqual([0]);
  expect(clashes(s, WIKI, 2, 4)).toEqual([]);
});

test("the technique solver rates by the hardest technique needed", () => {
  const s = SPECS[9];
  // Wikipedia's puzzle falls to naked singles alone.
  const wiki = rate(s, WIKI);
  expect(wiki.solved).toBe(true);
  expect(wiki.tech).toBe(1);
  expect(rate(s, WIKI_SOLUTION)).toEqual({ solved: true, tech: 0, uses: [0, 0, 0, 0, 0] });
  // Not enough clues for any technique: stuck, not solved.
  expect(rate(s, new Array(81).fill(0)).solved).toBe(false);
  // Generated puzzles of the top levels cannot be solved with easier techniques.
  for (const level of [8, 9, 10]) {
    const p = generate(level, seeded(level));
    expect(rate(p.spec, p.givens, 1).solved).toBe(false);
    expect(rate(p.spec, p.givens, 4).solved).toBe(true);
    expect(rate(p.spec, p.givens).tech).toBe(LEVELS[level - 1].minTech);
  }
  const p9 = generate(9, seeded(9));
  expect(rate(p9.spec, p9.givens, 2).solved).toBe(false);
  const p10 = generate(10, seeded(10));
  expect(rate(p10.spec, p10.givens, 3).solved).toBe(false);
});

test("every level at many seeds: one solution, the intended clue count and technique", () => {
  for (const { level, p } of puzzles()) {
    const cfg = LEVELS[level - 1];
    const k = p.givens.length - emptyCount(p);
    expect(p.spec).toBe(SPECS[cfg.size]);
    expect(p.givens.length).toBe(cfg.size * cfg.size);
    expect(isValid(p.spec, p.solution)).toBe(true);
    p.givens.forEach((v, c) => v && expect(v).toBe(p.solution[c]));
    expect(countSolutions(p.spec, p.givens)).toBe(1);
    expect(solve(p.spec, p.givens)).toEqual(p.solution);
    expect(k).toBeGreaterThanOrEqual(cfg.givens[0]);
    expect(k).toBeLessThanOrEqual(cfg.givens[1]);
    expect(p.rating.solved).toBe(true);
    expect(p.rating.tech).toBeGreaterThanOrEqual(cfg.minTech);
    expect(p.rating.tech).toBeLessThanOrEqual(cfg.maxTech);
  }
}, 120000);

test("puzzles differ between seeds", () => {
  for (const level of [1, 5, 7]) {
    const keys = new Set<string>();
    for (let i = 0; i < 20; i++) keys.add(generate(level, seeded(i + 1)).givens.join(""));
    expect(keys.size).toBeGreaterThan(15);
  }
});

test("difficulty rises over the ten levels", () => {
  expect(LEVELS.length).toBe(10);
  for (let i = 1; i < LEVELS.length; i++) {
    const a = LEVELS[i - 1], b = LEVELS[i];
    expect(b.size).toBeGreaterThanOrEqual(a.size);
    if (b.size === a.size) {
      expect(b.minTech).toBeGreaterThanOrEqual(a.minTech);
      // Same grid: fewer clues (a smaller share of the grid) and a technique that is not easier.
      expect(b.givens[1]).toBeLessThan(a.givens[1]);
      expect(b.givens[0]).toBeLessThanOrEqual(a.givens[0]);
      expect(b.maxTech).toBeGreaterThanOrEqual(a.maxTech);
    }
  }
  expect(LEVELS.map(l => l.size)).toEqual([4, 4, 4, 4, 6, 6, 9, 9, 9, 9]);
  expect(LEVELS[8].minTech).toBe(3);
  expect(LEVELS[9].minTech).toBe(4);
  // Measured: mean technique rating of generated 9x9 puzzles never drops from level to level and ends well above where it starts.
  const mean = (level: number) => {
    const all = [...puzzles([level])].map(x => x.p.rating.tech);
    return all.reduce((a, b) => a + b, 0) / all.length;
  };
  const m = [7, 8, 9, 10].map(mean);
  for (let i = 1; i < m.length; i++) expect(m[i]).toBeGreaterThan(m[i - 1]);
}, 30000);

test("colour dots for the first two levels and for the youngest on small grids", () => {
  for (const band of ["tiny", "kid", "teen", "adult"] as const) {
    expect(useDots(LEVELS[0], band)).toBe(true);
    expect(useDots(LEVELS[1], band)).toBe(true);
    for (const l of LEVELS.filter(l => l.size === 9)) expect(useDots(l, band)).toBe(false);
  }
  expect(useDots(LEVELS[3], "tiny")).toBe(true);
  expect(useDots(LEVELS[5], "tiny")).toBe(true);
  expect(useDots(LEVELS[3], "kid")).toBe(false);
  expect(useDots(LEVELS[5], "adult")).toBe(false);
});

test("stars: time against par, mistakes and hints", () => {
  const par = 100;
  expect(starsForRun(par, 80, 0, 0)).toBe(3);
  expect(starsForRun(par, 150, 0, 0)).toBe(3);
  expect(starsForRun(par, 300, 0, 0)).toBe(1);
  expect(starsForRun(par, 90, 1, 0)).toBe(3);
  expect(starsForRun(par, 90, 2, 0)).toBe(3);
  expect(starsForRun(par, 90, 3, 0)).toBe(2);
  expect(starsForRun(par, 90, 5, 0)).toBe(1);
  expect(starsForRun(par, 90, 0, 1)).toBe(2);
  expect(starsForRun(par, 90, 0, 2)).toBe(2);
  expect(starsForRun(par, 90, 0, 3)).toBe(1);
  expect(hintCap(0)).toBe(3);
  expect(runScore(par, 50, 0)).toBe(1);
  expect(runScore(par, 300, 0)).toBeCloseTo(0.4);
  // Slower and sloppier never scores better.
  for (let m = 0; m < 5; m++) for (let s = 50; s < 400; s += 50) {
    expect(runScore(par, s + 50, m)).toBeLessThanOrEqual(runScore(par, s, m));
    expect(runScore(par, s, m + 1)).toBeLessThanOrEqual(runScore(par, s, m));
  }
});

test("par grows with the work and shrinks with age", () => {
  const p = generate(7, seeded(3));
  const e = emptyCount(p);
  const [tiny, kid, teen, adult] = (["tiny", "kid", "teen", "adult"] as const).map(b => parSeconds(p.cfg, e, b));
  expect(tiny).toBeGreaterThan(kid);
  expect(kid).toBeGreaterThan(teen);
  expect(teen).toBeGreaterThan(adult);
  expect(parSeconds(LEVELS[9], 50, "adult")).toBeGreaterThan(parSeconds(LEVELS[6], 50, "adult"));
  // A first level for a 4-year-old takes about a minute and a half at par, a top level for an adult several minutes.
  const first = generate(1, seeded(1));
  expect(parSeconds(first.cfg, emptyCount(first), "tiny")).toBeLessThan(100);
  const last = generate(10, seeded(1));
  expect(parSeconds(last.cfg, emptyCount(last), "adult")).toBeGreaterThan(120);
});

test("a finished grid built from the puzzle plus correct placements equals the solution", () => {
  const p: Puzzle = generate(6, seeded(2));
  const grid = p.givens.slice();
  for (let c = 0; c < grid.length; c++) if (!grid[c]) {
    // Each placement is legal against what is on the board.
    expect(clashes(p.spec, grid, c, p.solution[c])).toEqual([]);
    grid[c] = p.solution[c];
  }
  expect(grid).toEqual(p.solution);
});
