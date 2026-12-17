import { expect, test } from "bun:test";
import { BANDS } from "../src/core/types";
import {
  adjacent, countSolutions, DISTINCT, drag, emptyPaths, friendAt, generate, graphOf, hint, isJoined, layout, LEVELS, levelCfg, LOOKALIKES, MAX_LEVEL, mistakeLimit, neighbours, nextCell, ownerMap, PALETTE, parSeconds, pickFriends,
  press, release, START_LEVELS, starsForMistakes, starsForRound, timeScore, validate, type Paths, type Puzzle,
} from "../src/games/friends/logic";
import { cubeCell, cubeEdgeCount, cubeGeometry, cubeGraph, gridGraph, LEFT, nearestNode, pickNeighbour, RIGHT, STEP_FRACTION, TOP, type Graph, type Pt } from "../src/games/friends/graph";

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

/** Independent brute force (another search order, no pruning): pairs one after another along every simple path, then check the cover. */
function brute(shape: number | Graph, ends: readonly (readonly [number, number])[]): number {
  const nb = neighbours(shape);
  const used = new Uint8Array(nb.length);
  for (const [a, b] of ends) used[a] = used[b] = 1;
  let free = nb.length - 2 * ends.length;
  let count = 0;
  const pair = (i: number) => {
    if (i === ends.length) {
      if (free === 0) count++;
      return;
    }
    const walk = (c: number) => {
      for (const d of nb[c]) {
        if (d === ends[i][1]) pair(i + 1);
        else if (!used[d]) {
          used[d] = 1;
          free--;
          walk(d);
          free++;
          used[d] = 0;
        }
      }
    };
    walk(ends[i][0]);
  };
  pair(0);
  return count;
}

/**
 * Second independent counter, for boards too big for `brute`: colour every dot (row by row) so that a friend dot has exactly one
 * same-colour neighbour and every other dot exactly two, pruning a dot as soon as its degree can no longer come out right; at the
 * end each colour must be one path from its first to its second friend (no stray loops). Counts up to `limit`. Because it counts
 * same-colour neighbours it only sees solutions whose paths never touch themselves (the book convention), so it can count fewer
 * than `brute`, never more.
 */
function colourings(shape: number | Graph, ends: readonly (readonly [number, number])[], limit = 2): number {
  const nb = neighbours(shape);
  const N = nb.length;
  const colour = new Int8Array(N).fill(-1);
  const need = new Uint8Array(N).fill(2);
  ends.forEach(([a, b], i) => {
    colour[a] = colour[b] = i;
    need[a] = need[b] = 1;
  });
  const preset = Int8Array.from(colour);
  let count = 0;
  /** Dot `u` (coloured) can still end with its required number of same-colour neighbours. */
  const feasible = (u: number) => {
    let same = 0;
    let unset = 0;
    for (const v of nb[u]) {
      if (colour[v] < 0) unset++;
      else if (colour[v] === colour[u]) same++;
    }
    return same <= need[u] && same + unset >= need[u];
  };
  const joined = () => {
    for (let i = 0; i < ends.length; i++) {
      let size = 0;
      for (let c = 0; c < N; c++) if (colour[c] === i) size++;
      let prev = -1;
      let at = ends[i][0];
      let seen = 1;
      while (at !== ends[i][1]) {
        const next = nb[at].find(v => v !== prev && colour[v] === i);
        if (next === undefined) return false;
        prev = at;
        at = next;
        seen++;
      }
      if (seen !== size) return false;
    }
    return true;
  };
  const fill = (c: number): void => {
    if (count >= limit) return;
    if (c === N) {
      if (joined()) count++;
      return;
    }
    if (preset[c] >= 0) return fill(c + 1);
    for (let x = 0; x < ends.length; x++) {
      colour[c] = x;
      if (feasible(c) && nb[c].every(v => colour[v] < 0 || feasible(v))) fill(c + 1);
    }
    colour[c] = -1;
  };
  // friends must be feasible from the start too
  if (!ends.every(([a, b]) => feasible(a) && feasible(b))) return 0;
  fill(0);
  return count;
}

/** Test boards: a puzzle built from explicit paths (cell lists), emoji by index. */
function board(n: number, paths: number[][]): Puzzle {
  return { level: 1, n, pairs: paths.map((p, i) => ({ a: p[0], b: p[p.length - 1], emoji: DISTINCT[i] })), solution: paths };
}
const rc = (n: number) => (r: number, c: number) => r * n + c;

const SEEDS = 12;
/** The flat levels (1-10): the original suite below runs on these, unchanged. */
const FLAT = LEVELS.filter(l => !l.variants.some(v => v.cube));
const ALL = FLAT.flatMap(cfg => Array.from({ length: SEEDS }, (_, i) => ({ cfg, p: generate(cfg.level, seeded((i + 1) * 7919 + cfg.level)) })));

test("thirteen levels with the planned boards: ten flat, three cube", () => {
  expect(LEVELS.length).toBe(13);
  expect(MAX_LEVEL).toBe(13);
  LEVELS.forEach((l, i) => expect(l.level).toBe(i + 1));
  expect(FLAT.length).toBe(10);
  expect(LEVELS.map(l => l.variants.map(v => `${v.cube ? "cube" : ""}${v.n}/${v.pairs}`))).toEqual([
    ["3/2"], ["4/3"], ["4/4"], ["5/4"], ["5/5"], ["6/5", "6/6"], ["6/6"], ["7/6", "7/7"], ["7/7", "7/8", "8/8"], ["8/8", "8/9"],
    ["cube3/3", "cube3/4"], ["cube4/5", "cube4/6"], ["cube5/8", "cube5/9"],
  ]);
  for (const b of BANDS) expect(START_LEVELS[b]).toBeGreaterThanOrEqual(1);
  expect(START_LEVELS.tiny).toBe(1);
  expect(levelCfg(0).level).toBe(1);
  expect(levelCfg(99).level).toBe(13);
  // difficulty never drops as the level grows within each family: dots of the biggest variant (the cube tiers have fewer dots than
  // 8x8 but a harder topology)
  const dots = (v: { n: number; cube?: boolean }) => (v.cube ? 3 : 1) * v.n * v.n;
  const hardest = LEVELS.map(l => Math.max(...l.variants.map(dots)));
  expect(hardest.slice(0, 10)).toEqual([...hardest.slice(0, 10)].sort((a, b) => a - b));
  expect(hardest.slice(10)).toEqual([27, 48, 75]);
});

test("the palette has a colour per pair and the friends are all different emoji", () => {
  const most = Math.max(...LEVELS.flatMap(l => l.variants.map(v => v.pairs)));
  expect(PALETTE.length).toBeGreaterThanOrEqual(most);
  expect(new Set(PALETTE).size).toBe(PALETTE.length);
  expect(new Set(DISTINCT).size).toBe(DISTINCT.length);
  for (const g of LOOKALIKES) expect(new Set(g).size).toBe(g.length);
  for (let s = 1; s <= 30; s++) {
    for (const [count, alike] of [[2, 0], [5, 2], [8, 8], [9, 8]] as const) {
      const got = pickFriends(count, alike, seeded(s));
      expect(got.length).toBe(count);
      expect(new Set(got).size).toBe(count);
      // `alike` friends come from look-alike groups, in groups of at least two
      const inGroups = got.filter(e => LOOKALIKES.some(g => g.includes(e)));
      expect(inGroups.length).toBeGreaterThanOrEqual(Math.min(alike, count));
    }
  }
});

test("the solver agrees with brute force on many random small boards", () => {
  const rng = seeded(11);
  let seen = [0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const n = rng() < 0.5 ? 3 : 4;
    const k = 2 + Math.floor(rng() * 3);
    const cells = Array.from({ length: n * n }, (_, c) => c).sort(() => rng() - 0.5);
    const ends = Array.from({ length: k }, (_, j) => [cells[2 * j], cells[2 * j + 1]] as const);
    const want = brute(n, ends);
    const got = countSolutions(n, ends, 1000);
    expect(got.aborted).toBe(false);
    expect(got.count).toBe(want);
    expect(countSolutions(n, ends, 2).count).toBe(Math.min(2, want));
    expect(colourings(n, ends, 1000)).toBeLessThanOrEqual(want);
    seen[Math.min(2, want)]++;
  }
  // the sample covered none, one and several solutions
  expect(seen.every(x => x > 5)).toBe(true);
});

test("hand-made boards: forced, impossible, and several solutions", () => {
  const f = rc(3);
  // three rows: each pair has to run straight along its row
  const rowsEnds = [[f(0, 0), f(0, 2)], [f(1, 0), f(1, 2)], [f(2, 0), f(2, 2)]] as const;
  const forced = countSolutions(3, rowsEnds);
  expect(forced.count).toBe(1);
  expect(forced.solution).toEqual([[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
  expect(brute(3, rowsEnds)).toBe(1);
  // a 2x2 with two diagonal pairs cannot be joined
  expect(countSolutions(2, [[0, 3], [1, 2]]).count).toBe(0);
  // the first pair's friends sit side by side, the second pair has to wind round everything else
  const side = [[f(0, 0), f(0, 1)], [f(2, 2), f(2, 1)]] as const;
  expect(countSolutions(3, side, 5).count).toBe(brute(3, side));
  // one pair alone from corner to corner: a snake along the rows or along the columns
  const lone = countSolutions(3, [[0, 8]], 10);
  expect(lone.count).toBe(brute(3, [[0, 8]]));
  expect(lone.count).toBe(2);
  expect(countSolutions(3, [[0, 8]], 1).count).toBe(1);
});

test("a reconstructed 5x5 book sample: four winding paths fill the grid, and it is unique", () => {
  const n = 5;
  const f = rc(n);
  // C top left, A winding down the right side, B round the middle, D at the bottom left (a unique board of the family in the photo)
  const letters = ["CCCAA", "BBBBA", "BDDBA", "BDBBA", "DDAAA"];
  const cells: Record<string, number[]> = {};
  letters.forEach((row, r) => [...row].forEach((ch, c) => (cells[ch] ??= []).push(f(r, c))));
  const A = [22, 23, 24, 19, 14, 9, 4, 3];
  const B = [17, 18, 13, 8, 7, 6, 5, 10, 15];
  const C = [0, 1, 2];
  const D = [12, 11, 16, 21, 20];
  expect([...A].sort((a, b) => a - b)).toEqual(cells.A);
  expect([...B].sort((a, b) => a - b)).toEqual(cells.B);
  const p = board(n, [A, B, C, D]);
  expect(validate(p, p.solution)).toBe("ok");
  const ends = p.pairs.map(q => [q.a, q.b] as const);
  const r = countSolutions(n, ends, 2);
  expect(r.count).toBe(1);
  expect(r.solution).toEqual([A, B, C, D]);
  expect(brute(n, ends)).toBe(1);
});

test("every generated puzzle: right size, unique, valid solution, no path touches itself, friends once per pair", () => {
  for (const { cfg, p } of ALL) {
    const v = cfg.variants.find(x => x.n === p.n && x.pairs === p.pairs.length);
    expect(v).toBeDefined();
    expect(p.level).toBe(cfg.level);
    expect(p.solution.length).toBe(p.pairs.length);
    p.pairs.forEach((q, i) => {
      expect(p.solution[i][0]).toBe(q.a);
      expect(p.solution[i][p.solution[i].length - 1]).toBe(q.b);
      expect(p.solution[i].length).toBeGreaterThanOrEqual(cfg.minLen);
      p.solution[i].forEach((c, j) => p.solution[i].forEach((d, m) => expect(Math.abs(j - m) <= 1 || !adjacent(p.n, c, d)).toBe(true)));
    });
    expect(new Set(p.pairs.map(q => q.emoji)).size).toBe(p.pairs.length);
    expect(new Set(p.pairs.flatMap(q => [q.a, q.b])).size).toBe(2 * p.pairs.length);
    expect(validate(p, p.solution)).toBe("ok");
    const r = countSolutions(p.n, p.pairs.map(q => [q.a, q.b] as const), 2, 5_000_000);
    expect(r.aborted).toBe(false);
    expect(r.count).toBe(1);
    expect(r.solution).toEqual(p.solution);
    expect(colourings(p.n, p.pairs.map(q => [q.a, q.b] as const))).toBe(1);
    if (p.n <= 5) expect(brute(p.n, p.pairs.map(q => [q.a, q.b] as const))).toBe(1);
  }
});

test("look-alike friends appear from the level that asks for them", () => {
  for (const { cfg, p } of ALL) {
    // friends that have a look-alike (same group) on the same board
    const alike = p.pairs.filter(q => LOOKALIKES.some(g => g.includes(q.emoji) && p.pairs.some(o => o !== q && g.includes(o.emoji)))).length;
    if (cfg.alike === 0) expect(alike).toBe(0);
    else expect(alike).toBeGreaterThanOrEqual(Math.min(cfg.alike, p.pairs.length));
  }
});

test("layouts partition the grid into the asked number of paths", () => {
  const rng = seeded(3);
  let made = 0;
  for (let i = 0; i < 300; i++) {
    const l = layout(6, 5, 2, rng);
    if (!l) continue;
    made++;
    expect(l.length).toBe(5);
    expect(l.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: 36 }, (_, c) => c));
    l.forEach(path => path.slice(1).forEach((c, j) => expect(adjacent(6, path[j], c)).toBe(true)));
  }
  expect(made).toBeGreaterThan(10);
});

test("generation is seedable and fast enough for a phone (all levels, many seeds)", () => {
  expect(generate(7, seeded(5))).toEqual(generate(7, seeded(5)));
  expect(generate(7, seeded(5))).not.toEqual(generate(7, seeded(6)));
  for (const cfg of LEVELS) {
    const times: number[] = [];
    for (let s = 1; s <= 40; s++) {
      const t0 = performance.now();
      generate(cfg.level, seeded(s * 31 + cfg.level));
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    // generous bounds for a loaded CI machine; typical medians are a few ms
    expect(times[20]).toBeLessThan(60);
    expect(times[39]).toBeLessThan(400);
  }
});

// ---------------------------------------------------------------- validity checker

/** 3x3: A along the top, B along the middle, C along the bottom. */
const rows = board(3, [[0, 1, 2], [3, 4, 5], [6, 7, 8]]);

test("validate accepts any valid cover and says what is wrong otherwise", () => {
  expect(validate(rows, rows.solution)).toBe("ok");
  // reversed paths are fine
  expect(validate(rows, [[2, 1, 0], [5, 4, 3], [8, 7, 6]])).toBe("ok");
  // another valid cover than the stored one is accepted: a snake along the rows or along the columns
  const lone = board(3, [[0, 1, 2, 5, 4, 3, 6, 7, 8]]);
  expect(validate(lone, lone.solution)).toBe("ok");
  expect(validate(lone, [[0, 3, 6, 7, 4, 1, 2, 5, 8]])).toBe("ok");
  const open = board(3, [[0, 6], [1, 2]]);
  expect(validate(open, [[0, 3, 6], [1, 2]])).toBe("gap");
  const two = board(2, [[0, 1], [2, 3]]);
  expect(validate(two, [[0, 1], [2, 3]])).toBe("ok");
  expect(validate(two, [[1, 0], [3, 2]])).toBe("ok");
  // a pair that is not joined
  expect(validate(rows, [[0, 1, 2], [3, 4], [6, 7, 8]])).toBe("missing");
  expect(validate(rows, [[0, 1, 2], [], [6, 7, 8]])).toBe("missing");
  expect(validate(rows, [[0, 1, 2], [3, 4, 5]])).toBe("shape");
  // gaps: every pair joined, a dot unused (cover rule)
  const gapBoard = board(3, [[0, 2], [6, 8]]);
  expect(validate(gapBoard, [[0, 1, 2], [6, 7, 8]])).toBe("gap");
  // crossings: both paths use dot 4
  const cross = board(3, [[1, 7], [3, 5]]);
  expect(validate(cross, [[1, 4, 7], [3, 4, 5]])).toBe("cross");
  // a path through another pair's friend
  expect(validate(rows, [[0, 1, 2], [3, 4, 5], [6, 7, 8, 5, 8]])).not.toBe("ok");
  const through = board(3, [[0, 2], [1, 7]]);
  expect(validate(through, [[0, 1, 2], [1, 4, 7]])).toBe("cross");
  // a jump over a dot, a repeated dot, a dot off the board
  expect(validate(rows, [[0, 2], [3, 4, 5], [6, 7, 8]])).toBe("shape");
  expect(validate(rows, [[0, 1, 0, 1, 2], [3, 4, 5], [6, 7, 8]])).toBe("shape");
  expect(validate(rows, [[0, 1, 2], [3, 4, 5], [6, 7, 8, 9, 8]])).not.toBe("ok");
  expect(validate(rows, [[0, 4, 2], [3, 4, 5], [6, 7, 8]])).toBe("shape");
});

// ---------------------------------------------------------------- pen model

/** 4x4: four rows, one pair per row (a board for the pen tests; its uniqueness does not matter there). */
const small = board(4, [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15]]);

test("a friend press starts its path afresh; empty dots do nothing", () => {
  const e = emptyPaths(small);
  expect(press(small, e, 5)).toBeNull();
  const a = press(small, e, 0)!;
  expect(a).toMatchObject({ active: 0, tap: false });
  expect(a.paths[0]).toEqual([0]);
  const b = press(small, [[0, 1, 2], [], [], []], 3)!;
  expect(b.paths[0]).toEqual([3]);
  expect(friendAt(small, 3)).toBe(0);
  expect(friendAt(small, 5)).toBe(-1);
  // input is not mutated
  expect(e).toEqual([[], [], [], []]);
});

test("drawing: extend, join at the partner, a joined path only retracts", () => {
  let paths: Paths = press(small, emptyPaths(small), 0)!.paths;
  let s = drag(small, paths, 0, 1);
  expect(s).toMatchObject({ kind: "extend", cut: -1, joined: false });
  paths = s.paths;
  paths = drag(small, paths, 0, 2).paths;
  s = drag(small, paths, 0, 3);
  expect(s.joined).toBe(true);
  expect(isJoined(small.pairs[0], s.paths[0])).toBe(true);
  expect(s.paths[0]).toEqual([0, 1, 2, 3]);
  paths = s.paths;
  // nothing further, nothing for a dot that is not a neighbour
  expect(drag(small, paths, 0, 7).kind).toBe("none");
  expect(drag(small, paths, 0, 9).kind).toBe("none");
  // back over its own path retracts one dot at a time
  s = drag(small, paths, 0, 2);
  expect(s.kind).toBe("retract");
  expect(s.paths[0]).toEqual([0, 1, 2]);
  // a tip that touches an earlier dot of its own path retracts to it (a U-turn closing in)
  const loop: Paths = [[0, 1, 5, 4], [], [], []];
  expect(drag(small, loop, 0, 0).paths[0]).toEqual([0]);
  expect(drag(small, loop, 0, 1).kind).toBe("none"); // 1 is not a neighbour of 4
});

test("entering another path cuts it back to just before the dot (a mistake); other friends are never cut", () => {
  // pair 0 runs 0-1-2; pair 1 has 4-5-6; pair 0 now pushes down from 2 into 6
  const paths: Paths = [[0, 1, 2], [4, 5, 6], [], []];
  let s = drag(small, paths, 0, 6);
  expect(s).toMatchObject({ kind: "extend", cut: 1, joined: false });
  expect(s.paths[0]).toEqual([0, 1, 2, 6]);
  expect(s.paths[1]).toEqual([4, 5]);
  // step into the very dot after the friend: 5 is the second dot of pair 1's path
  s = drag(small, [[1], [4, 5, 6], [], []], 0, 5);
  expect(s.cut).toBe(1);
  expect(s.paths[1]).toEqual([4]);
  // a friend of another pair is refused
  s = drag(small, [[0, 1, 2], [], [], []], 0, 3 + 4);
  expect(s.kind).toBe("none");
  s = drag(small, [[0, 1, 2], [], [], []], 0, 3);
  expect(s.joined).toBe(true);
  const before: Paths = [[0, 1, 2, 6], [4, 5], [], []];
  expect(drag(small, before, 0, 7).kind).toBe("none");
  // the cut path also loses its joined state
  s = drag(small, [[1, 2], [4, 5, 6, 7], [], []], 0, 6);
  expect(s.paths[1]).toEqual([4, 5]);
  expect(isJoined(small.pairs[1], s.paths[1])).toBe(false);
});

test("pressing a body keeps the path up to there; a tap clears; lifting a drawn path keeps it", () => {
  const paths: Paths = [[0, 1, 2], [4, 5, 6, 7], [], []];
  const pr = press(small, paths, 6)!;
  expect(pr).toMatchObject({ active: 1, tap: true });
  expect(pr.paths[1]).toEqual([4, 5, 6]);
  expect(release(pr.paths, 1, true)[1]).toEqual([]);
  // dragged on from the body: no clearing
  expect(release(pr.paths, 1, false)[1]).toEqual([4, 5, 6]);
  // a friend pressed and released at once leaves no stub
  const stub = press(small, paths, 4)!;
  expect(release(stub.paths, 1, false)[1]).toEqual([]);
  // a stroke that did move keeps its path
  expect(release([[0, 1], [], [], []], 0, false)[0]).toEqual([0, 1]);
  expect(release(paths, 0, false)).toBe(paths);
});

test("ownerMap marks friends and path dots", () => {
  const o = ownerMap(small, [[0, 1], [4], [], []]);
  expect([o[0], o[1], o[3], o[4], o[5], o[12], o[10]]).toEqual([0, 0, 0, 1, -1, 3, -1]);
});

test("nextCell: the dominant axis wins, a wobble never skips a dot and never flaps", () => {
  const n = 5;
  const tip = 2 * n + 2; // centre (2.5, 2.5)
  expect(nextCell(n, tip, 2.5, 2.5)).toBe(-1);
  expect(nextCell(n, tip, 3.05, 2.5)).toBe(-1); // 0.55 from the centre: only 0.05 into the next dot
  expect(nextCell(n, tip, 3.15, 2.5)).toBe(tip + 1);
  expect(nextCell(n, tip, 1.8, 2.5)).toBe(tip - 1);
  expect(nextCell(n, tip, 2.5, 3.3)).toBe(tip + n);
  expect(nextCell(n, tip, 2.5, 1.8)).toBe(tip - n);
  // diagonal wobble: x is 0.9 away, y 0.4: horizontal only
  expect(nextCell(n, tip, 3.4, 2.9)).toBe(tip + 1);
  expect(nextCell(n, tip, 3.4, 3.7)).toBe(tip + n); // y further out than x: vertical first
  // never off the board
  expect(nextCell(n, 0, -0.5, 0.5)).toBe(-1);
  expect(nextCell(n, 0, 0.5, -0.5)).toBe(-1);
  expect(nextCell(n, n * n - 1, 4.5, 5.5)).toBe(-1);
  // a fast finger: repeat from the new tip until it is on the dot
  let at = 0;
  for (let g = 0; g < 20; g++) {
    const c = nextCell(n, at, 3.5, 2.5);
    if (c < 0) break;
    at = c;
  }
  expect(at).toBe(2 * n + 3);
});

test("simulated drags with a wobbly finger draw the stored solution and validate", () => {
  for (const { p } of ALL.filter((_, i) => i % 3 === 0)) {
    const rng = seeded(p.n * 100 + p.pairs.length);
    let paths = emptyPaths(p);
    for (let k = 0; k < p.pairs.length; k++) {
      paths = press(p, paths, p.solution[k][0])!.paths;
      for (const c of p.solution[k].slice(1)) {
        // finger travels towards the next dot's centre with a little noise; follow it dot by dot like the component does
        const x = (c % p.n) + 0.5 + (rng() - 0.5) * 0.4;
        const y = Math.floor(c / p.n) + 0.5 + (rng() - 0.5) * 0.4;
        for (let guard = 0; guard < 4; guard++) {
          const nx = nextCell(p.n, paths[k][paths[k].length - 1], x, y);
          if (nx < 0) break;
          const s = drag(p, paths, k, nx);
          expect(s.cut).toBe(-1);
          paths = s.paths;
        }
      }
      expect(isJoined(p.pairs[k], paths[k])).toBe(true);
      paths = release(paths, k, false);
    }
    expect(validate(p, paths)).toBe("ok");
  }
});

// ---------------------------------------------------------------- hint

/** A path is a stretch of the solution path (read from either friend). */
const followsSolution = (p: Puzzle, k: number, path: number[]) => {
  const ref = path[0] === p.pairs[k].b ? [...p.solution[k]].reverse() : p.solution[k];
  return path.every((c, i) => c === ref[i]);
};

test("hints from an empty board draw the stored solution, three dots at a time", () => {
  const p = generate(4, seeded(21));
  let paths = emptyPaths(p);
  let hints = 0;
  for (; hints < 40; hints++) {
    const h = hint(p, paths);
    if (!h) break;
    expect(h.cells.length).toBeGreaterThan(0);
    expect(h.cells.length).toBeLessThanOrEqual(3);
    expect(followsSolution(p, h.pair, h.paths[h.pair])).toBe(true);
    h.cells.forEach(c => expect(h.paths[h.pair]).toContain(c));
    paths = h.paths;
  }
  expect(hints).toBeGreaterThan(p.pairs.length - 1);
  expect(hints).toBeLessThan(40);
  expect(validate(p, paths)).toBe("ok");
  expect(hint(p, paths)).toBeNull();
});

test("a hint repairs wrong boards: the pair it works on follows the solution and no dot is used twice", () => {
  const rng = seeded(4);
  for (let round = 0; round < 60; round++) {
    const p = ALL[Math.floor(rng() * ALL.length)].p;
    // a board of random wandering (with cuts), as a player trying things might leave it
    let paths = emptyPaths(p);
    for (let k = 0; k < p.pairs.length; k++) {
      paths = press(p, paths, rng() < 0.5 ? p.pairs[k].a : p.pairs[k].b)!.paths;
      for (let step = 0; step < Math.floor(rng() * 6); step++) {
        const tip = paths[k][paths[k].length - 1];
        const options = neighbours(p.n)[tip];
        paths = drag(p, paths, k, options[Math.floor(rng() * options.length)]).paths;
      }
    }
    const h = hint(p, paths);
    expect(h).not.toBeNull();
    expect(followsSolution(p, h!.pair, h!.paths[h!.pair])).toBe(true);
    expect(h!.paths[h!.pair].length).toBeGreaterThan(1);
    const flat = h!.paths.flat();
    expect(new Set(flat).size).toBe(flat.length);
  }
});

// ---------------------------------------------------------------- stars

test("par grows with dots and pairs and the younger the band the longer", () => {
  for (const b of BANDS) expect(parSeconds(64, 9, b)).toBeGreaterThan(parSeconds(9, 2, b));
  expect(parSeconds(25, 5, "tiny")).toBeGreaterThan(parSeconds(25, 5, "kid"));
  expect(parSeconds(25, 5, "kid")).toBeGreaterThan(parSeconds(25, 5, "teen"));
  expect(parSeconds(25, 5, "teen")).toBeGreaterThan(parSeconds(25, 5, "adult"));
  // tiny at level 1 has a minute-ish: playable round of about a minute
  expect(parSeconds(9, 2, "tiny")).toBeLessThan(80);
  expect(parSeconds(64, 9, "adult")).toBeLessThan(120);
});

test("stars: mistakes allowed grow with the level, time against par, a hint caps at 2", () => {
  expect(mistakeLimit(1)).toBe(1);
  expect(mistakeLimit(10)).toBe(4);
  expect(starsForMistakes(0, 1)).toBe(3);
  expect(starsForMistakes(1, 1)).toBe(3);
  expect(starsForMistakes(2, 1)).toBe(2);
  expect(starsForMistakes(4, 1)).toBe(1);
  expect(starsForMistakes(4, 10)).toBe(3);
  expect(starsForMistakes(13, 10)).toBe(1);
  expect(timeScore(30, 20)).toBe(1);
  expect(timeScore(30, 30)).toBe(1);
  expect(timeScore(30, 120)).toBeCloseTo(0);
  expect(starsForRound(0, 20, 30, 0, 5)).toBe(3);
  expect(starsForRound(0, 20, 30, 1, 5)).toBe(2);
  expect(starsForRound(0, 20, 30, 3, 5)).toBe(2);
  expect(starsForRound(0, 200, 30, 0, 5)).toBe(1);
  expect(starsForRound(0, 75, 30, 0, 5)).toBe(2);
  expect(starsForRound(9, 20, 30, 0, 5)).toBe(1);
});

// ================================================================ the cube (levels 11-13)

const CUBE_LEVELS = LEVELS.filter(l => l.variants.some(v => v.cube));
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const tileEdges = (t: Pt[]) => t.map((p, i) => [p, t[(i + 1) % t.length]] as const);
const cellsOf = (g: Graph) => Array.from({ length: g.size }, (_, c) => c);

/** 2-colour the graph by breadth first search: null when it has an odd cycle; also tells whether every cell was reached. */
function twoColour(g: Graph): { bipartite: boolean; connected: boolean } {
  const colour = new Int8Array(g.size).fill(-1);
  colour[0] = 0;
  const queue = [0];
  let bipartite = true;
  for (let h = 0; h < queue.length; h++) {
    for (const d of g.nb[queue[h]]) {
      if (colour[d] < 0) {
        colour[d] = 1 - colour[queue[h]];
        queue.push(d);
      } else if (colour[d] === colour[queue[h]]) bipartite = false;
    }
  }
  return { bipartite, connected: queue.length === g.size };
}

test("cube graph: 3 n^2 cells and 6 n^2 - 3 n edges (3 faces x 2 n (n - 1) inside, 3 n across the folds), symmetric, no loops", () => {
  for (const n of [2, 3, 4, 5]) {
    const g = cubeGraph(n);
    expect(g.size).toBe(3 * n * n);
    expect(g.nb.length).toBe(3 * n * n);
    const edges = g.nb.reduce((s, list) => s + list.length, 0) / 2;
    expect(edges).toBe(3 * 2 * n * (n - 1) + 3 * n);
    expect(edges).toBe(6 * n * n - 3 * n);
    expect(cubeEdgeCount(n)).toBe(edges);
    g.nb.forEach((list, a) => {
      expect(new Set(list).size).toBe(list.length);
      for (const b of list) {
        expect(b).not.toBe(a);
        expect(g.nb[b]).toContain(a);
      }
    });
    expect(cubeGraph(n)).toBe(g); // cached
  }
});

test("cube graph: two cells are adjacent exactly when their drawn rhombi share an edge (folds included)", () => {
  for (const n of [2, 3, 4, 5]) {
    const g = cubeGraph(n);
    const { tiles } = cubeGeometry(n);
    for (let a = 0; a < g.size; a++) {
      for (let b = a + 1; b < g.size; b++) {
        const shared = tileEdges(tiles[a]).some(([p, q]) => tileEdges(tiles[b]).some(([r, s]) => (dist(p, r) < 1e-9 && dist(q, s) < 1e-9) || (dist(p, s) < 1e-9 && dist(q, r) < 1e-9)));
        expect(g.nb[a].includes(b)).toBe(shared);
      }
    }
  }
});

test("cube graph: degrees by cell class", () => {
  for (const n of [2, 3, 4, 5]) {
    const g = cubeGraph(n);
    const geo = cubeGeometry(n);
    const hist: Record<number, number> = {};
    for (const list of g.nb) hist[list.length] = (hist[list.length] ?? 0) + 1;
    // inner cells 4, cells along an outer side 3 (2 (n - 1) per face), the three outer corners of the silhouette 2
    expect(hist).toEqual({ 2: 3, 3: 6 * (n - 1), 4: 3 * (n - 1) ** 2 });
    // the degree-2 cells are the ones at the silhouette corners where two outer sides meet (top, lower right, lower left vertices)
    const corners = [geo.outline[0], geo.outline[2], geo.outline[4]];
    const low = cellsOf(g).filter(c => g.nb[c].length === 2);
    expect(low.length).toBe(3);
    for (const c of low) expect(corners.some(v => geo.tiles[c].some(p => dist(p, v) < 1e-9))).toBe(true);
    // every cell at the near corner (where all three faces meet) has all four neighbours
    for (const f of [TOP, LEFT, RIGHT]) expect(g.nb[cubeCell(n, f, 0, 0)].length).toBe(4);
  }
});

test("cube graph: the three cells at the near corner form a triangle (the only one), the graph is connected but not bipartite; the flat grid is bipartite", () => {
  for (const n of [2, 3, 4, 5]) {
    const g = cubeGraph(n);
    const [t, l, r] = [TOP, LEFT, RIGHT].map(f => cubeCell(n, f, 0, 0));
    expect(g.nb[t]).toEqual(expect.arrayContaining([l, r]));
    expect(g.nb[l]).toEqual(expect.arrayContaining([t, r]));
    expect(g.nb[r]).toEqual(expect.arrayContaining([t, l]));
    // they all touch the near corner of the drawing (the origin)
    for (const c of [t, l, r]) expect(cubeGeometry(n).tiles[c].some(p => dist(p, [0, 0]) < 1e-9)).toBe(true);
    // the neighbours of the top corner cell lie on all three faces
    expect(new Set(g.nb[t].map(c => Math.floor(c / (n * n)))).size).toBe(3);
    let triangles = 0;
    for (let a = 0; a < g.size; a++) for (const b of g.nb[a]) for (const c of g.nb[b]) if (a < b && b < c && g.nb[a].includes(c)) triangles++;
    expect(triangles).toBe(1);
    expect(twoColour(g)).toEqual({ bipartite: false, connected: true });
    expect(twoColour(gridGraph(n))).toEqual({ bipartite: true, connected: true });
  }
});

test("cube drawing: cells are unit rhombi, face tints are three different faces, neighbours across a fold are 0.866 apart", () => {
  const n = 4;
  const geo = cubeGeometry(n);
  expect(geo.centres.length).toBe(3 * n * n);
  expect(geo.face.filter(f => f === TOP).length).toBe(n * n);
  const g = cubeGraph(n);
  for (let c = 0; c < g.size; c++) {
    expect(tileEdges(geo.tiles[c]).map(([p, q]) => dist(p, q)).every(d => Math.abs(d - 1) < 1e-9)).toBe(true);
    for (const d of g.nb[c]) {
      const step = dist(geo.centres[c], geo.centres[d]);
      expect(step).toBeCloseTo(geo.face[c] === geo.face[d] ? 1 : Math.sqrt(3) / 2, 9);
    }
  }
  // the hexagon: 2 n cos(30deg) wide and 2 n high
  expect(geo.width).toBeCloseTo(Math.sqrt(3) * n, 9);
  expect(geo.height).toBe(2 * n);
});

/** All paths between each pair, counted with another search order and no pruning, on small random boards of any graph. */
test("solver agrees with brute force on the cube (n = 2, random friends) and on a few n = 3 boards", () => {
  const g = cubeGraph(2);
  const rng = seeded(77);
  let solvable = 0;
  let several = 0;
  for (let t = 0; t < 400; t++) {
    const k = 1 + Math.floor(rng() * 3);
    const cells = shuffleBy(cellsOf(g), rng).slice(0, 2 * k);
    const ends = Array.from({ length: k }, (_, i) => [cells[2 * i], cells[2 * i + 1]] as const);
    const want = brute(g, ends);
    const got = countSolutions(g, ends, 1000);
    expect(got.aborted).toBe(false);
    expect(got.count).toBe(want);
    expect(countSolutions(g, ends, 2).count).toBe(Math.min(2, want));
    if (want > 0) solvable++;
    if (want > 1) several++;
  }
  expect(solvable).toBeGreaterThan(40);
  expect(several).toBeGreaterThan(10);
  // n = 3: layouts the generator makes, counted by brute force (3 pairs keeps it cheap)
  const g3 = cubeGraph(3);
  let checked = 0;
  for (let t = 0; t < 1000 && checked < 6; t++) {
    const paths = layout(g3, 3, 2, rng);
    if (!paths) continue;
    const ends = paths.map(p => [p[0], p[p.length - 1]] as const);
    expect(countSolutions(g3, ends, 1_000_000).count).toBe(brute(g3, ends));
    checked++;
  }
  expect(checked).toBe(6);
});

function shuffleBy<T>(list: T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

test("a hand-made cube board: paths cross a fold and the corner, and the solver finds the only cover", () => {
  const n = 2;
  const g = cubeGraph(n);
  const c = (f: number, r: number, col: number) => cubeCell(n, f, r, col);
  // the 12 cells in two paths: one over the top face and down the left face across the fold, one for the rest
  const A = [c(TOP, 1, 1), c(TOP, 1, 0), c(TOP, 0, 0), c(LEFT, 0, 0), c(LEFT, 1, 0)];
  const rest = cellsOf(g).filter(x => !A.includes(x));
  expect(rest.length).toBe(7);
  // walk the remaining cells as one path if possible: brute force finds covers for these ends, the solver must count the same
  const ends = [[A[0], A[A.length - 1]] as const, [c(RIGHT, 0, 0), c(RIGHT, 1, 1)] as const];
  expect(countSolutions(g, ends, 100).count).toBe(brute(g, ends));
  // validate walks the cube graph: a path may cross a fold, not jump
  const p: Puzzle = { level: 11, n, cube: true, pairs: [{ a: A[0], b: A[4], emoji: "🐶" }], solution: [A] };
  expect(validate(p, [A])).toBe("gap");
  expect(validate(p, [[A[0], A[2], A[3], A[4]]])).toBe("shape");
  expect(adjacent(g, A[2], A[3])).toBe(true);
  expect(adjacent(g, c(TOP, 1, 1), c(RIGHT, 1, 1))).toBe(false);
  // drag follows fold edges and the corner triangle, and refuses a non-neighbour
  let paths = press(p, emptyPaths(p), A[0])!.paths;
  for (const cell of A.slice(1)) {
    const s = drag(p, paths, 0, cell);
    expect(s.kind).toBe("extend");
    paths = s.paths;
  }
  expect(isJoined(p.pairs[0], paths[0])).toBe(true);
  expect(drag(p, [[A[0]]], 0, c(RIGHT, 1, 1)).kind).toBe("none");
  const corner = drag(p, [[c(TOP, 0, 0)]], 0, c(RIGHT, 0, 0));
  expect(corner.kind).toBe("extend");
  expect(drag(p, corner.paths, 0, c(LEFT, 0, 0)).kind).toBe("extend");
});

test("every generated cube puzzle: right board, unique (two independent counters), solution is an induced-path cover", () => {
  for (const cfg of CUBE_LEVELS) {
    const seeds = cfg.level === 13 ? 30 : 50;
    for (let s = 1; s <= seeds; s++) {
      const p = generate(cfg.level, seeded(s * 104729 + cfg.level));
      expect(p.cube).toBe(true);
      expect(p.level).toBe(cfg.level);
      expect(cfg.variants.some(v => v.n === p.n && v.pairs === p.pairs.length)).toBe(true);
      const g = graphOf(p);
      expect(g).toBe(cubeGraph(p.n));
      expect(g.size).toBe(3 * p.n * p.n);
      expect(p.solution.length).toBe(p.pairs.length);
      p.pairs.forEach((q, i) => {
        const path = p.solution[i];
        expect(path[0]).toBe(q.a);
        expect(path[path.length - 1]).toBe(q.b);
        expect(path.length).toBeGreaterThanOrEqual(cfg.minLen);
        // an induced path: consecutive cells are neighbours, no two others are (this includes the corner triangle)
        path.forEach((x, j) => path.forEach((y, m) => expect(adjacent(g, x, y)).toBe(Math.abs(j - m) === 1)));
      });
      expect(p.solution.flat().sort((a, b) => a - b)).toEqual(cellsOf(g));
      expect(new Set(p.pairs.map(q => q.emoji)).size).toBe(p.pairs.length);
      expect(validate(p, p.solution)).toBe("ok");
      const ends = p.pairs.map(q => [q.a, q.b] as const);
      const r = countSolutions(g, ends, 2, 5_000_000);
      expect(r.aborted).toBe(false);
      expect(r.count).toBe(1);
      expect(r.solution).toEqual(p.solution);
      if (g.size <= 48) expect(colourings(g, ends)).toBe(1);
    }
  }
});

test("cube puzzles: the pen, the hint and the verdict work across folds", () => {
  const rng = seeded(5);
  for (const cfg of CUBE_LEVELS) {
    const p = generate(cfg.level, seeded(cfg.level * 31));
    const g = graphOf(p);
    // draw the stored solution dot by dot
    let paths = emptyPaths(p);
    for (let k = 0; k < p.pairs.length; k++) {
      paths = press(p, paths, p.solution[k][0])!.paths;
      for (const cell of p.solution[k].slice(1)) {
        const s = drag(p, paths, k, cell);
        expect(s.kind).toBe("extend");
        expect(s.cut).toBe(-1);
        paths = s.paths;
      }
      expect(isJoined(p.pairs[k], paths[k])).toBe(true);
    }
    expect(validate(p, paths)).toBe("ok");
    // wandering plus hints repairs the board without ever using a dot twice
    let wrong = emptyPaths(p);
    for (let k = 0; k < p.pairs.length; k++) {
      wrong = press(p, wrong, rng() < 0.5 ? p.pairs[k].a : p.pairs[k].b)!.paths;
      for (let step = 0; step < Math.floor(rng() * 6); step++) {
        const options = g.nb[wrong[k][wrong[k].length - 1]];
        wrong = drag(p, wrong, k, options[Math.floor(rng() * options.length)]).paths;
      }
    }
    let hints = 0;
    for (; hints < 60; hints++) {
      const h = hint(p, wrong);
      if (!h) break;
      expect(h.cells.length).toBeGreaterThan(0);
      expect(h.cells.length).toBeLessThanOrEqual(3);
      const flat = h.paths.flat();
      expect(new Set(flat).size).toBe(flat.length);
      wrong = h.paths;
    }
    expect(hints).toBeLessThan(60);
    expect(validate(p, wrong)).toBe("ok");
  }
});

// ---------------------------------------------------------------- pointing on the cube

const centresOf = (n: number) => cubeGeometry(n).centres;
const towards = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

test("pickNeighbour: a finger on a neighbour's centre picks it, everywhere on the cube (folds and corner included)", () => {
  for (const n of [2, 3, 4, 5]) {
    const g = cubeGraph(n);
    const centres = centresOf(n);
    for (let tip = 0; tip < g.size; tip++) {
      for (const c of g.nb[tip]) {
        expect(pickNeighbour(g, centres, tip, centres[c][0], centres[c][1])).toBe(c);
        // a step and a half away along the same line still picks it
        const far = towards(centres[tip], centres[c], 1.5);
        expect(pickNeighbour(g, centres, tip, far[0], far[1])).toBe(c);
      }
      // on the tip's own dot nothing happens
      expect(pickNeighbour(g, centres, tip, centres[tip][0], centres[tip][1])).toBe(-1);
    }
  }
});

test("pickNeighbour: the finger must be 0.6 of a step along before the pen steps (the flat grid's hysteresis)", () => {
  const n = 3;
  const g = cubeGraph(n);
  const centres = centresOf(n);
  expect(STEP_FRACTION).toBe(0.6);
  for (let tip = 0; tip < g.size; tip++) {
    for (const c of g.nb[tip]) {
      const near = towards(centres[tip], centres[c], 0.55);
      expect(pickNeighbour(g, centres, tip, near[0], near[1])).toBe(-1);
      const past = towards(centres[tip], centres[c], 0.65);
      expect(pickNeighbour(g, centres, tip, past[0], past[1])).toBe(c);
    }
  }
});

test("pickNeighbour: after a step the same finger position never steps back, and it never names a non-neighbour", () => {
  const rng = seeded(9);
  for (const n of [3, 5]) {
    const g = cubeGraph(n);
    const centres = centresOf(n);
    for (let t = 0; t < 4000; t++) {
      const tip = Math.floor(rng() * g.size);
      const [x, y] = [centres[tip][0] + (rng() - 0.5) * 3, centres[tip][1] + (rng() - 0.5) * 3];
      const c = pickNeighbour(g, centres, tip, x, y);
      if (c < 0) continue;
      expect(g.nb[tip]).toContain(c);
      expect(pickNeighbour(g, centres, c, x, y)).not.toBe(tip);
    }
  }
});

test("pickNeighbour at the near corner: four neighbours in four different screen directions, the best-aligned one wins from every direction", () => {
  for (const n of [2, 3, 5]) {
    const g = cubeGraph(n);
    const centres = centresOf(n);
    const tip = cubeCell(n, TOP, 0, 0);
    expect(g.nb[tip].length).toBe(4);
    const dirs = g.nb[tip].map(c => Math.atan2(centres[c][1] - centres[tip][1], centres[c][0] - centres[tip][0]));
    // one neighbour on the left face, one on the right face (across the folds), two on the top face
    expect(g.nb[tip].map(c => cubeGeometry(n).face[c]).sort()).toEqual([TOP, TOP, LEFT, RIGHT]);
    const sorted = [...dirs].sort((a, b) => a - b);
    // the gaps between the four directions: 60 degrees (left face / right face, both "down"), 90, 90 and 120
    const gaps = sorted.map((d, i) => (((sorted[(i + 1) % 4] - d + 2 * Math.PI) % (2 * Math.PI)) * 180) / Math.PI).sort((a, b) => a - b);
    gaps.forEach((gap, i) => expect(gap).toBeCloseTo([60, 90, 90, 120][i], 9));
    // sweep the finger round the dot at 1.3 steps (the widest gap, 120 degrees, needs 0.6 / cos 60 = 1.2): always a pick, always the neighbour with the smallest angle to the finger
    for (let deg = 1; deg < 360; deg += 3) {
      const a = (deg * Math.PI) / 180;
      const x = centres[tip][0] + 1.3 * Math.cos(a);
      const y = centres[tip][1] + 1.3 * Math.sin(a);
      const best = g.nb[tip].reduce((b, c, i) => {
        const diff = (d: number) => Math.abs(Math.atan2(Math.sin(d - a), Math.cos(d - a)));
        return diff(dirs[i]) < diff(dirs[g.nb[tip].indexOf(b)]) ? c : b;
      });
      expect(pickNeighbour(g, centres, tip, x, y)).toBe(best);
    }
  }
});

test("pickNeighbour across a fold: straight ahead turns into another screen direction, and the pen still follows the finger", () => {
  const n = 4;
  const g = cubeGraph(n);
  const centres = centresOf(n);
  // walk from the top face over the fold onto the left face, then on down the left face: a finger following the dots' centres
  const route = [cubeCell(n, TOP, 3, 2), cubeCell(n, TOP, 2, 2), cubeCell(n, TOP, 1, 2), cubeCell(n, TOP, 0, 2), cubeCell(n, LEFT, 0, 2), cubeCell(n, LEFT, 1, 2), cubeCell(n, LEFT, 2, 2)];
  // the route runs one way on the top face (along e2) and another (straight down) on the left face
  const dir = (a: number, b: number) => Math.atan2(centres[b][1] - centres[a][1], centres[b][0] - centres[a][0]);
  expect(Math.abs(dir(route[2], route[3]) - dir(route[4], route[5]))).toBeGreaterThan(1);
  let tip = route[0];
  for (const target of route.slice(1)) {
    const next = pickNeighbour(g, centres, tip, centres[target][0], centres[target][1]);
    expect(next).toBe(target);
    tip = next;
  }
  // a fast finger that jumps three dots ahead is followed one dot at a time
  tip = route[0];
  const end = centres[route[3]];
  const seen: number[] = [];
  for (let guard = 0; guard < 10; guard++) {
    const c = pickNeighbour(g, centres, tip, end[0], end[1]);
    if (c < 0) break;
    seen.push(c);
    tip = c;
  }
  expect(seen).toEqual(route.slice(1, 4));
});

test("nearestNode: the touched dot within a generous radius, nothing outside the cube", () => {
  const n = 5;
  const centres = centresOf(n);
  for (let c = 0; c < centres.length; c++) {
    expect(nearestNode(centres, centres[c][0], centres[c][1], 0.62)).toBe(c);
    expect(nearestNode(centres, centres[c][0] + 0.2, centres[c][1] - 0.15, 0.62)).toBe(c);
  }
  // halfway between two neighbours still hits one of them
  const g = cubeGraph(n);
  for (let c = 0; c < g.size; c++) for (const d of g.nb[c]) expect([c, d]).toContain(nearestNode(centres, (centres[c][0] + centres[d][0]) / 2, (centres[c][1] + centres[d][1]) / 2, 0.62));
  expect(nearestNode(centres, 20, 20, 0.62)).toBe(-1);
});
