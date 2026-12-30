import { expect, test } from "bun:test";
import { BANDS } from "../src/core/types";
import {
  ALL_ORIENTS, DIR_LIST, FACES, generate, LEVELS, matrixOf, MAX_LEVEL, mirrorOf, OPPOSITE, orientsOf, parSeconds, REFERENCE, revisitsOf, roll, SIDES, START_LEVELS,
  starsForMistakes, starsForRound, STEP, turnsOf, VEC, type Dir, type Face, type Orient, type Puzzle, type Side,
} from "../src/games/dice/logic";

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

const SEEDS = 40;
function* puzzles(seeds = SEEDS) {
  for (const cfg of LEVELS) for (let s = 1; s <= seeds; s++) yield { cfg, s, p: generate(cfg.level, seeded(s * 7919 + cfg.level)) };
}

// ---- an independent die: six pip faces as vectors, turned by 3x3 matrices (physical axes: x east, y north, z up) ----

type V = [number, number, number];
type M = [V, V, V];
const mul = (m: M, v: V): V => [0, 1, 2].map(i => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) as V;
/** Quarter turns about the axis pointing east / north, written out as matrices: rolling east tips the top towards east. */
const TURN: Record<Dir, M> = {
  E: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
  W: [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  N: [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  S: [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
};
const WORLD: Record<Side, V> = { U: [0, 0, 1], D: [0, 0, -1], N: [0, 1, 0], S: [0, -1, 0], E: [1, 0, 0], W: [-1, 0, 0] };

/** Which pip count points at `side` after rolling the die from `start` along `dirs`: every face is a vector that is turned by every roll. */
function independent(start: Orient, dirs: Dir[], side: Side): Face {
  // where each pip face points now: begin with the start pose, then turn every face vector by every roll
  const vec: Record<number, V> = {};
  for (const s of SIDES) vec[start[s]] = WORLD[s];
  for (const d of dirs) for (const f of FACES) vec[f] = mul(TURN[d], vec[f]);
  return FACES.find(f => vec[f].join() === WORLD[side].join())!;
}

const sum7 = (o: Orient) => SIDES.every(s => o[s] + o[OPPOSITE[s]] === 7);
const det = (a: V, b: V, c: V) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
/** Right-handed: the normals of faces 1, 2, 3 form a positively oriented triple (1-2-3 counterclockwise round their corner seen from outside). */
const rightHanded = (o: Orient) => {
  const at = (f: Face) => WORLD[SIDES.find(s => o[s] === f)!];
  return det(at(1), at(2), at(3)) === 1;
};

test("levels: exactly ten, rising in length, grids that hold the path", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  LEVELS.forEach((l, i) => {
    expect(l.level).toBe(i + 1);
    expect(l.minSteps).toBeLessThanOrEqual(l.maxSteps);
    expect(l.maxSteps).toBeLessThanOrEqual(2 * l.n * (l.n - 1));
    if (i) {
      expect(l.maxSteps).toBeGreaterThanOrEqual(LEVELS[i - 1].maxSteps);
      expect(l.n).toBeGreaterThanOrEqual(LEVELS[i - 1].n);
    }
  });
  // the brief: 1-2 steps; 3-5; 6-9; 10-14; 15-25
  expect([LEVELS[0].minSteps, LEVELS[1].maxSteps]).toEqual([1, 2]);
  for (const l of LEVELS.slice(2, 4)) expect([l.minSteps >= 3, l.maxSteps <= 5]).toEqual([true, true]);
  for (const l of LEVELS.slice(4, 6)) expect([l.minSteps >= 6, l.maxSteps <= 9]).toEqual([true, true]);
  for (const l of LEVELS.slice(6, 8)) expect([l.minSteps >= 10, l.maxSteps <= 14]).toEqual([true, true]);
  for (const l of LEVELS.slice(8)) expect([l.minSteps >= 15, l.maxSteps <= 25]).toEqual([true, true]);
  for (const b of BANDS) expect(START_LEVELS[b]).toBeGreaterThanOrEqual(1);
  for (const b of BANDS) expect(START_LEVELS[b]).toBeLessThanOrEqual(MAX_LEVEL);
  expect(START_LEVELS.tiny).toBe(1);
  expect(LEVELS.filter(l => l.twoFaces).map(l => l.level)).toEqual([10]);
});

test("the die: 24 positions, opposite faces add up to 7, one handedness, never a mirror die", () => {
  expect(ALL_ORIENTS.length).toBe(24);
  expect(new Set(ALL_ORIENTS.map(o => SIDES.map(s => o[s]).join())).size).toBe(24);
  for (const o of ALL_ORIENTS) {
    expect(new Set(SIDES.map(s => o[s])).size).toBe(6);
    expect(sum7(o)).toBe(true);
    expect(rightHanded(o)).toBe(true);
  }
  expect(rightHanded(REFERENCE)).toBe(true);
  // the mirror image (swap a pair of opposite faces) is a legal-looking die with the wrong hand and is never among the 24
  for (const side of ["U", "S", "E"] as Side[]) {
    const m = mirrorOf(REFERENCE, side);
    expect(sum7(m)).toBe(true);
    expect(rightHanded(m)).toBe(false);
    expect(ALL_ORIENTS.some(o => SIDES.every(s => o[s] === m[s]))).toBe(false);
  }
});

test("rolling is a rotation: four tips in one direction come home, back-and-forth cancels, hand and sums survive", () => {
  const r = seeded(5);
  for (const o of ALL_ORIENTS) {
    for (const d of DIR_LIST) {
      let x = o;
      for (let i = 0; i < 4; i++) x = roll(x, d);
      expect(x).toEqual(o);
      const back: Dir = { N: "S", S: "N", E: "W", W: "E" }[d] as Dir;
      expect(roll(roll(o, d), back)).toEqual(o);
    }
  }
  let o = REFERENCE;
  for (let i = 0; i < 2000; i++) {
    o = roll(o, DIR_LIST[Math.floor(r() * 4)]);
    expect(sum7(o) && rightHanded(o)).toBe(true);
  }
  // rolling east: the top goes to the east side, the east side to the bottom
  const e = roll(REFERENCE, "E");
  expect([e.E, e.D, e.W, e.U, e.N, e.S]).toEqual([REFERENCE.U, REFERENCE.E, REFERENCE.D, REFERENCE.W, REFERENCE.N, REFERENCE.S]);
});

test("the CSS matrix turns the die's own frame into the orientation, and rolls compose with the face table", () => {
  for (const o of ALL_ORIENTS) {
    const m = matrixOf(o);
    expect(m.length).toBe(16);
    // columns: where faces 3 (east), 2 (south), 1 (up) of the reference die point
    const col = (k: number) => m.slice(4 * k, 4 * k + 3);
    expect(col(0)).toEqual([...VEC[SIDES.find(s => o[s] === 3)!]]);
    expect(col(1)).toEqual([...VEC[SIDES.find(s => o[s] === 2)!]]);
    expect(col(2)).toEqual([...VEC[SIDES.find(s => o[s] === 1)!]]);
    // a proper rotation of the screen frame: determinant +1
    expect(det(col(0) as V, col(1) as V, col(2) as V)).toBe(1);
  }
  expect(matrixOf(REFERENCE)).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
});

test("generated puzzles agree with an independent simulation of the die", () => {
  let n = 0;
  for (const { p } of puzzles()) {
    n++;
    expect(independent(p.start, p.dirs, p.ask)).toBe(p.answer);
    const end = orientsOf(p).pop()!;
    for (const s of SIDES) expect(independent(p.start, p.dirs, s)).toBe(end[s]);
    // exactly one of the six pip faces is right
    expect(FACES.filter(f => f === p.answer).length).toBe(1);
  }
  expect(n).toBe(10 * SEEDS);
});

test("start orientation: a real die, opposite sums, one hand; levels 1-4 only the 8 'smallest on top' positions", () => {
  for (const { cfg, p } of puzzles()) {
    expect(sum7(p.start)).toBe(true);
    expect(rightHanded(p.start)).toBe(true);
    if (cfg.level <= 4) expect(p.start.U < p.start.S && p.start.U < p.start.E).toBe(true);
  }
  const seen = new Set<string>();
  for (let s = 1; s <= 400; s++) seen.add(SIDES.map(x => generate(5, seeded(s)).start[x]).join());
  expect(seen.size).toBeGreaterThan(8);
});

function cellKey(c: { c: number; r: number }) {
  return `${c.c},${c.r}`;
}

test("paths: neighbours only, on the grid, no standing still, no line used twice, end cell differs from the start", () => {
  for (const { cfg, p } of puzzles()) {
    expect(p.n).toBe(cfg.n);
    expect(p.dirs.length).toBeGreaterThanOrEqual(cfg.minSteps);
    expect(p.dirs.length).toBeLessThanOrEqual(cfg.maxSteps);
    expect(p.cells.length).toBe(p.dirs.length + 1);
    const used = new Set<string>();
    p.cells.forEach((c, i) => {
      expect(c.c >= 0 && c.c < p.n && c.r >= 0 && c.r < p.n).toBe(true);
      if (!i) return;
      const a = p.cells[i - 1];
      expect(Math.abs(a.c - c.c) + Math.abs(a.r - c.r)).toBe(1);
      expect(a.c + STEP[p.dirs[i - 1]].dc).toBe(c.c);
      expect(a.r + STEP[p.dirs[i - 1]].dr).toBe(c.r);
      const e = [cellKey(a), cellKey(c)].sort().join("|");
      expect(used.has(e)).toBe(false);
      used.add(e);
    });
    // start and end shading come from the first and last cell
    expect(cellKey(p.cells[0])).not.toBe(cellKey(p.cells[p.cells.length - 1]));
    expect(turnsOf(p.dirs)).toBeGreaterThanOrEqual(cfg.minTurns);
    expect(revisitsOf(p.cells)).toBeGreaterThanOrEqual(cfg.minRevisits);
  }
});

test("every level hits its brief: turns, crossings and revisits where promised", () => {
  const rng = seeded(11);
  let crossed = 0;
  for (let i = 0; i < 60; i++) {
    const a = generate(2, rng);
    expect(turnsOf(a.dirs)).toBeLessThanOrEqual(1);
    const b = generate(3, rng);
    expect(turnsOf(b.dirs)).toBeGreaterThanOrEqual(1);
    const c = generate(8, rng);
    if (revisitsOf(c.cells) > 0) crossed++;
  }
  expect(crossed).toBe(60);
});

test("questions: level 1-5 top only, 6 top / bottom / front, 7+ any place; all asked places turn up", () => {
  const asked = new Map<number, Set<Side>>();
  for (const { cfg, p } of puzzles(60)) {
    expect(cfg.asks).toContain(p.ask);
    (asked.get(cfg.level) ?? asked.set(cfg.level, new Set()).get(cfg.level)!).add(p.ask);
  }
  for (let l = 1; l <= 5; l++) expect([...asked.get(l)!]).toEqual(["U"]);
  expect([...asked.get(6)!].sort()).toEqual(["D", "S", "U"]);
  for (let l = 7; l <= 10; l++) expect(asked.get(l)!.size).toBe(6);
});

test("level 1 needs no deduction: the answer is a number shown at the start", () => {
  for (let s = 1; s <= 200; s++) {
    const p = generate(1, seeded(s));
    expect(p.dirs.length).toBe(1);
    expect([p.start.U, p.start.S, p.start.E]).toContain(p.answer);
  }
});

test("faces shown at the start: three until level 9, two on level 10, and the answer never depends on the hidden face's hand", () => {
  for (const { cfg, p } of puzzles(80)) {
    if (cfg.level < 10) {
      expect(p.hidden).toBeNull();
      continue;
    }
    expect(["U", "S", "E"]).toContain(p.hidden as Side);
    // the two shown faces fix the die only up to a mirror image: the mirror must give the same answer
    const m = mirrorOf(p.start, p.hidden!);
    expect(orientsOf({ start: m, dirs: p.dirs }).pop()![p.ask]).toBe(p.answer);
    expect(independent(m, p.dirs, p.ask)).toBe(p.answer);
    // and the answer is among what the two shown faces and the opposite-sum rule give
    const shown = (["U", "S", "E"] as Side[]).filter(s => s !== p.hidden).map(s => p.start[s]);
    expect([...shown, ...shown.map(v => 7 - v)]).toContain(p.answer);
  }
});

test("answers are spread over all six faces", () => {
  for (const l of [2, 5, 8, 10]) {
    const count = new Map<number, number>();
    for (let s = 1; s <= 300; s++) {
      const p = generate(l, seeded(s * 31 + l));
      count.set(p.answer, (count.get(p.answer) ?? 0) + 1);
    }
    expect(count.size).toBe(6);
    for (const c of count.values()) expect(c).toBeGreaterThan(20);
  }
});

test("generation is seedable", () => {
  const a = generate(9, seeded(42));
  const b = generate(9, seeded(42));
  expect(b).toEqual(a);
  expect(generate(9, seeded(43))).not.toEqual(a);
});

test("stars: one slip is free, two wrong picks 2, guessing 1; slowness costs stars; watching caps at 1", () => {
  expect([0, 1, 2, 3, 5].map(starsForMistakes)).toEqual([3, 3, 2, 1, 1]);
  for (const band of BANDS) {
    const par = parSeconds(8, band, "U");
    expect(starsForRound(0, par * 0.5, par, false)).toBe(3);
    expect(starsForRound(0, par * 1.5, par, false)).toBe(3);
    expect(starsForRound(0, par * 2.3, par, false)).toBe(2);
    expect(starsForRound(0, par * 4, par, false)).toBe(1);
    expect(starsForRound(1, par * 0.5, par, false)).toBe(3);
    expect(starsForRound(2, par * 0.5, par, false)).toBe(2);
    expect(starsForRound(3, par * 0.5, par, false)).toBe(1);
    expect(starsForRound(1, par * 4, par, false)).toBe(1);
    expect(starsForRound(0, par * 0.5, par, true)).toBe(1);
  }
});

test("par grows with the path and scales with the age band", () => {
  for (const band of BANDS) {
    let prev = 0;
    for (const steps of [1, 2, 4, 8, 15, 25]) {
      const p = parSeconds(steps, band, "U");
      expect(p).toBeGreaterThan(prev);
      prev = p;
    }
    expect(parSeconds(5, band, "D")).toBeGreaterThan(parSeconds(5, band, "U"));
  }
  const at = (b: (typeof BANDS)[number]) => parSeconds(6, b, "U");
  expect(at("tiny")).toBeGreaterThan(at("kid"));
  expect(at("kid")).toBeGreaterThan(at("teen"));
  expect(at("teen")).toBeGreaterThan(at("adult"));
});

test("a puzzle round trip: the shown puzzle replays to its claimed face", () => {
  const p: Puzzle = generate(7, seeded(3));
  const os = orientsOf(p);
  expect(os.length).toBe(p.dirs.length + 1);
  expect(os[os.length - 1][p.ask]).toBe(p.answer);
  p.dirs.forEach((d, i) => expect(os[i + 1]).toEqual(roll(os[i], d)));
});
