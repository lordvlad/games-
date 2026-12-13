import { expect, test } from "bun:test";
import { BANDS } from "../src/core/types";
import {
  adjacent, countSolutions, DISTINCT, drag, emptyPaths, friendAt, generate, hint, isJoined, layout, LEVELS, levelCfg, LOOKALIKES, MAX_LEVEL, mistakeLimit, neighbours, nextCell, ownerMap, PALETTE, parSeconds, pickFriends,
  press, release, START_LEVELS, starsForMistakes, starsForRound, timeScore, validate, type Paths, type Puzzle,
} from "../src/games/friends/logic";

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
function brute(n: number, ends: readonly (readonly [number, number])[]): number {
  const nb = neighbours(n);
  const used = new Uint8Array(n * n);
  for (const [a, b] of ends) used[a] = used[b] = 1;
  let free = n * n - 2 * ends.length;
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
function colourings(n: number, ends: readonly (readonly [number, number])[], limit = 2): number {
  const N = n * n;
  const nb = neighbours(n);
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
const ALL = LEVELS.flatMap(cfg => Array.from({ length: SEEDS }, (_, i) => ({ cfg, p: generate(cfg.level, seeded((i + 1) * 7919 + cfg.level)) })));

test("ten levels with the planned boards", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  LEVELS.forEach((l, i) => expect(l.level).toBe(i + 1));
  expect(LEVELS.map(l => l.variants.map(v => `${v.n}/${v.pairs}`))).toEqual([
    ["3/2"], ["4/3"], ["4/4"], ["5/4"], ["5/5"], ["6/5", "6/6"], ["6/6"], ["7/6", "7/7"], ["7/7", "7/8", "8/8"], ["8/8", "8/9"],
  ]);
  for (const b of BANDS) expect(START_LEVELS[b]).toBeGreaterThanOrEqual(1);
  expect(START_LEVELS.tiny).toBe(1);
  expect(levelCfg(0).level).toBe(1);
  expect(levelCfg(99).level).toBe(10);
  // difficulty never drops as the level grows: dots and pairs of the biggest variant
  const hardest = LEVELS.map(l => Math.max(...l.variants.map(v => v.n * v.n)));
  expect(hardest).toEqual([...hardest].sort((a, b) => a - b));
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
