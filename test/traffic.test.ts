import { expect, test } from "bun:test";
import {
  begin, explore, generate, GOAL, isSolved, LEVELS, levelCfg, MAX_LEVEL, occupancy, release, restart, settle, SIZE, slack, slideRange, solve, starsForMoves, threeStarMoves,
  TINY_CAP, twoStarMoves, undo, type Puzzle, type Vehicle,
} from "../src/games/traffic/logic";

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

/** A board drawn as six rows of six characters: R is the red car, other letters are vehicles, a dot is empty. */
function parse(rows: string[]): { vs: Vehicle[]; pos: number[] } {
  const cells = new Map<string, [number, number][]>();
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch !== "." && (cells.get(ch) ?? cells.set(ch, []).get(ch)!).push([r, c])));
  const vs: Vehicle[] = [];
  const pos: number[] = [];
  for (const ch of ["R", ...[...cells.keys()].filter(k => k !== "R")]) {
    const cs = cells.get(ch)!;
    const horiz = cs[0][0] === cs[1][0];
    vs.push({ lane: horiz ? cs[0][0] : cs[0][1], len: cs.length as 2 | 3, horiz });
    pos.push(horiz ? cs[0][1] : cs[0][0]);
  }
  return { vs, pos };
}

/** The board as rows of text again (every vehicle a letter, red an R). */
function draw(vs: Vehicle[], pos: number[]): string[] {
  const grid = occupancy(vs, pos);
  return Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => (grid[r * SIZE + c] ? (grid[r * SIZE + c] === 1 ? "R" : String.fromCharCode(64 + grid[r * SIZE + c])) : ".")).join(""));
}

/** Independent solver working on the text of the board (no lanes or places): every vehicle slides any distance in its direction. */
function brute(rows: string[]): number | null {
  const slides = (board: string[]): string[][] => {
    const out: string[][] = [];
    for (const ch of new Set(board.join("").replace(/\./g, ""))) {
      const cs: [number, number][] = [];
      board.forEach((row, r) => [...row].forEach((x, c) => x === ch && cs.push([r, c])));
      const [dr, dc] = cs[0][0] === cs[1][0] ? [0, 1] : [1, 0];
      for (const sign of [-1, 1]) {
        for (let k = 1; ; k++) {
          const moved = cs.map(([r, c]) => [r + dr * sign * k, c + dc * sign * k] as [number, number]);
          const edge = sign < 0 ? moved[0] : moved[moved.length - 1];
          if (edge[0] < 0 || edge[1] < 0 || edge[0] >= SIZE || edge[1] >= SIZE) break;
          // the cell newly covered must be empty (the vehicle's own cells are free for itself)
          if (board[edge[0]][edge[1]] !== "." && board[edge[0]][edge[1]] !== ch) break;
          const next = board.map(row => [...row]);
          cs.forEach(([r, c]) => (next[r][c] = "."));
          moved.forEach(([r, c]) => (next[r][c] = ch));
          out.push(next.map(row => row.join("")));
        }
      }
    }
    return out;
  };
  const key = (b: string[]) => b.join("");
  let level = [rows];
  const seen = new Set([key(rows)]);
  for (let d = 0; level.length; d++) {
    const next: string[][] = [];
    for (const b of level) {
      const row = b.find(r => r.includes("R"))!;
      if (row.endsWith("RR")) return d;
      for (const n of slides(b)) if (!seen.has(key(n))) (seen.add(key(n)), next.push(n));
    }
    level = next;
  }
  return null;
}

test("the solver finds the known optimum of hand-made boards", () => {
  const cases: [string[], number | null][] = [
    // red already at the exit
    [["......", "......", "....RR", "......", "......", "......"], 0],
    // a free road
    [["......", "......", "RR....", "......", "......", "......"], 1],
    // one car across the road that can step aside
    [["......", "...A..", "RR.A..", "......", "......", "......"], 2],
    // the blocker is boxed in on both sides: B up needs C to leave left, B down needs D to leave right; either way 3
    [["......", "..CC..", "RR.B..", "...B..", "...DD.", "......"], 3],
    // a horizontal vehicle in the red car's own row can never get out of the way
    [["......", "......", "RR.AA.", "......", "......", "......"], null],
    // two vehicles across the road, each with room to leave: two clearing moves and the drive out
    [[".....A", "....BA", "RR..BA", "...C..", "...C..", "......"], 3],
  ];
  for (const [rows, want] of cases) {
    const { vs, pos } = parse(rows);
    expect(solve(vs, pos)).toBe(want);
    expect(brute(rows)).toBe(want);
  }
});

test("a drag of any length is one move: sliding a truck three cells counts once", () => {
  const rows = ["...A..", "...A..", "RR.A..", "......", "......", "......"];
  const { vs, pos } = parse(rows);
  // the truck covers rows 0-2 of column 3: sliding it down by 3 clears the road in one drag, then the red car leaves
  expect(solve(vs, pos)).toBe(2);
  expect(brute(rows)).toBe(2);
});

test("the search distances agree with an independent solve for every board of a component", () => {
  const { vs, pos } = parse(["......", "..CC..", "RR.B..", "...B..", "...DD.", "......"]);
  const ex = explore(vs, pos)!;
  expect(ex).not.toBeNull();
  const rng = seeded(7);
  const at = new Array<number>(vs.length);
  for (let n = 0; n < 40; n++) {
    const s = Math.floor(rng() * ex.keys.length);
    ex.codec.decode(ex.keys[s], at);
    expect(solve(vs, at.slice())).toBe(ex.dist[s]);
    if (n < 6) expect(brute(draw(vs, at))).toBe(ex.dist[s]);
  }
});

/** Puzzles are made once for all tests: SEEDS per level. */
const SEEDS = 10;
const ALL = LEVELS.flatMap(cfg => Array.from({ length: SEEDS }, (_, i) => ({ cfg, s: i + 1, p: generate(cfg.level, seeded((i + 1) * 7919 + cfg.level)) })));

test("ten levels, ordered by crowding and by the fewest moves a solution needs", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  LEVELS.forEach((l, i) => {
    expect(l.level).toBe(i + 1);
    expect(l.moves[0]).toBeLessThanOrEqual(l.moves[1]);
    if (i > 0) {
      expect(l.moves[0]).toBeGreaterThanOrEqual(LEVELS[i - 1].moves[0]);
      expect(l.moves[1]).toBeGreaterThanOrEqual(LEVELS[i - 1].moves[1]);
      expect(l.vehicles[1]).toBeGreaterThanOrEqual(LEVELS[i - 1].vehicles[1]);
      expect(l.trucks).toBeGreaterThanOrEqual(LEVELS[i - 1].trucks);
    }
  });
  expect(levelCfg(0)).toBe(LEVELS[0]);
  expect(levelCfg(99)).toBe(LEVELS[9]);
});

test("generated boards are legal: inside the board, no overlap, red car alone in its row, an exit to reach", () => {
  for (const { cfg, p } of ALL) {
    const total = p.vehicles.reduce((n, v) => n + v.len, 0);
    const grid = occupancy(p.vehicles, p.start);
    expect(grid.filter(x => x > 0).length).toBe(total); // nothing overlaps
    p.vehicles.forEach((v, i) => {
      expect(p.start[i]).toBeGreaterThanOrEqual(0);
      expect(p.start[i] + v.len).toBeLessThanOrEqual(SIZE);
      expect(v.lane).toBeGreaterThanOrEqual(0);
      expect(v.lane).toBeLessThan(SIZE);
      if (i > 0 && v.horiz) expect(v.lane).not.toBe(p.vehicles[0].lane);
    });
    expect(p.vehicles[0]).toMatchObject({ horiz: true, len: 2 });
    expect([2, 3]).toContain(p.vehicles[0].lane);
    expect(p.vehicles.length).toBeLessThanOrEqual(cfg.vehicles[1]);
    expect(p.vehicles.length).toBeGreaterThanOrEqual(cfg.vehicles[0] - 1);
    expect(p.vehicles.filter(v => v.len === 3).length).toBeLessThanOrEqual(cfg.trucks);
    expect(isSolved(p.start)).toBe(false);
  }
});

test("every generated board is solvable and its par is the true optimum", () => {
  for (const { p } of ALL) {
    expect(solve(p.vehicles, p.start)).toBe(p.par);
    expect(p.par).toBeGreaterThanOrEqual(1);
  }
  // an independent solver on the drawn text agrees (one board per level; it is slow)
  for (const cfg of LEVELS) {
    const { p } = ALL.find(x => x.cfg === cfg && x.s === 1)!;
    expect(brute(draw(p.vehicles, p.start))).toBe(p.par);
  }
});

test("the optimum lies inside the level's window (the rare relaxed board is still close)", () => {
  for (const cfg of LEVELS) {
    const mine = ALL.filter(x => x.cfg === cfg).map(x => x.p);
    const inside = mine.filter(p => p.par >= cfg.moves[0] && p.par <= cfg.moves[1]);
    expect(inside.length).toBeGreaterThanOrEqual(Math.ceil(SEEDS * 0.7));
    mine.forEach(p => expect(p.inWindow).toBe(p.par >= cfg.moves[0]));
    mine.filter(p => !p.inWindow).forEach(p => expect(p.par).toBeGreaterThanOrEqual(cfg.moves[0] - 5));
  }
});

test("levels get harder: the mean optimum rises with the level", () => {
  const mean = (level: number) => {
    const ps = ALL.filter(x => x.cfg.level === level).map(x => x.p.par);
    return ps.reduce((a, b) => a + b, 0) / ps.length;
  };
  for (let l = 1; l < MAX_LEVEL; l++) expect(mean(l + 1)).toBeGreaterThan(mean(l));
  expect(mean(1)).toBeLessThan(3);
  expect(mean(10)).toBeGreaterThan(14);
});

test("the same seed makes the same puzzle; the youngest band stays on the easy levels", () => {
  const a = generate(5, seeded(42));
  const b = generate(5, seeded(42));
  expect(b).toEqual(a);
  for (let i = 0; i < 6; i++) {
    const tiny = generate(10, seeded(i + 1), "tiny");
    expect(tiny.par).toBeLessThanOrEqual(levelCfg(TINY_CAP).moves[1]);
    expect(tiny.vehicles.length).toBeLessThanOrEqual(levelCfg(TINY_CAP).vehicles[1]);
  }
  expect(generate(10, seeded(3), "adult").par).toBeGreaterThan(levelCfg(TINY_CAP).moves[1]);
});

const BOARD = ["......", "..CC..", "RR.B..", "...B..", "...DD.", "......"];

test("a vehicle slides only along its lane, up to the next vehicle or the wall", () => {
  const { vs, pos } = parse(BOARD);
  const grid = occupancy(vs, pos);
  // red car (row 2, cols 0-1): free up to the blocker in column 3
  expect(slideRange(vs, pos, 0, grid)).toEqual([0, 1]);
  // B (column 3, rows 2-3) is boxed in by C above and D below
  const b = vs.findIndex((v, i) => i > 0 && !v.horiz);
  expect(slideRange(vs, pos, b, grid)).toEqual([pos[b], pos[b]]);
  // C (row 1, cols 2-3) may slide left to the wall and right to the wall
  const c = vs.findIndex((v, i) => i > 0 && v.horiz && v.lane === 1);
  expect(slideRange(vs, pos, c, grid)).toEqual([0, 4]);
});

test("a drag stops at other vehicles and at the wall, never overlaps, never leaves the board", () => {
  const { vs, pos } = parse(BOARD);
  const play = begin({ vehicles: vs, start: pos } as Puzzle);
  // dragging the red car far to the right stops in front of B
  expect(settle(vs, play, 0, 4)).toBe(1);
  expect(settle(vs, play, 0, -3)).toBe(0);
  // random drags on generated boards keep the board legal
  const rng = seeded(11);
  for (const { p } of ALL.slice(0, 60)) {
    let play = begin(p);
    for (let n = 0; n < 12; n++) {
      const i = Math.floor(rng() * p.vehicles.length);
      const at = rng() * 12 - 3;
      const before = play;
      play = release(p.vehicles, play, i, at);
      const grid = occupancy(p.vehicles, play.pos);
      expect(grid.filter(x => x > 0).length).toBe(p.vehicles.reduce((s, v) => s + v.len, 0));
      play.pos.forEach((q, k) => {
        expect(q).toBeGreaterThanOrEqual(0);
        expect(q + p.vehicles[k].len).toBeLessThanOrEqual(SIZE);
        if (k !== i) expect(q).toBe(before.pos[k]); // only the dragged vehicle moves
      });
    }
  }
});

test("moves: one released drag that changed the place is one move, a drag back to the start is none", () => {
  const { vs, pos } = parse(["......", "......", "RR.AA.", "......", "......", "......"]);
  const puzzle = { vehicles: vs, start: pos } as Puzzle;
  const start = begin(puzzle);
  expect(start.moves).toBe(0);
  // red slides one cell right (blocked by A beyond), drag distances do not matter, only where it settles
  const one = release(vs, start, 0, 1.2);
  expect(one.pos[0]).toBe(1);
  expect(one.moves).toBe(1);
  // dragged out and back to where it began: nothing happened
  expect(release(vs, start, 0, 0.3)).toBe(start);
  expect(release(vs, start, 0, 0)).toBe(start);
  // a drag against the wall changes nothing either
  expect(release(vs, start, 0, -2)).toBe(start);
  // a vehicle with no room does not move however it is dragged
  const jam = parse(["......", "......", "RR.AA.", "......", "......", "......"]);
  const stuck = begin({ vehicles: jam.vs, start: jam.pos } as Puzzle);
  expect(release(jam.vs, stuck, 1, 3)).toBe(stuck);
  // moving there and back again are two moves
  const back = release(vs, one, 0, 0);
  expect(back.pos[0]).toBe(0);
  expect(back.moves).toBe(2);
});

test("undo takes the last move back but the counter keeps it; restart puts everything back and keeps the count", () => {
  const { vs, pos } = parse(["......", "......", "RR....", "A.....", "A.....", "......"]);
  const puzzle = { vehicles: vs, start: pos } as Puzzle;
  let play = begin(puzzle);
  expect(undo(play)).toBe(play);
  expect(restart(puzzle, play)).toBe(play);
  play = release(vs, play, 1, 4);
  play = release(vs, play, 0, 4);
  expect(play.moves).toBe(2);
  expect(isSolved(play.pos)).toBe(true);
  const u = undo(play);
  expect(u.pos[0]).toBe(0);
  expect(u.pos[1]).toBe(play.pos[1]);
  expect(u.moves).toBe(2);
  expect(u.history.length).toBe(1);
  const r = restart(puzzle, play);
  expect(r.pos).toEqual(pos);
  expect(r.moves).toBe(2);
  expect(r.history).toEqual([]);
  expect(GOAL).toBe(SIZE - 2);
});

test("stars: 3 within par plus a slack that grows with the level, 2 within about 1.6 times par, otherwise 1", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(slack)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4]);
  // level 3, par 5: 6 moves still earn 3 stars, up to 8 earn 2
  expect([5, 6, 7, 8, 9].map(m => starsForMoves(m, 5, 3))).toEqual([3, 3, 2, 2, 1]);
  // level 10, par 17: 3 stars to 21, 2 stars to 28 (1.6 x 17 = 27.2, rounded up)
  expect(threeStarMoves(17, 10)).toBe(21);
  expect(twoStarMoves(17, 10)).toBe(28);
  expect([17, 21, 22, 28, 29].map(m => starsForMoves(m, 17, 10))).toEqual([3, 3, 2, 2, 1]);
  // par 1: the two-star limit is still above the three-star one
  expect(twoStarMoves(1, 1)).toBeGreaterThan(threeStarMoves(1, 1));
  for (let level = 1; level <= MAX_LEVEL; level++) {
    for (let par = 1; par <= 25; par++) {
      let last = 3;
      for (let m = 0; m <= 60; m++) {
        const s = starsForMoves(m, par, level);
        expect(s).toBeLessThanOrEqual(last);
        last = s;
      }
      expect(starsForMoves(par, par, level)).toBe(3);
    }
  }
});
