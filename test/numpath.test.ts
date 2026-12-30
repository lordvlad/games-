import { expect, test } from "bun:test";
import { BANDS } from "../src/core/types";
import {
  countRoutes, crosses, generate, hintFor, inside, lastOf, LEVELS, levelCfg, MAX_LEVEL, mistakeLimit, nextNumber, parSeconds, routes, segDist, seqOf, START_LEVELS, starsForMistakes, slipsAllowed,
  starsForRound, timeScore, touch, type Puzzle,
} from "../src/games/numpath/logic";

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

/** Puzzles are made once for all tests: SEEDS per level. */
const SEEDS = 20;
const ALL = LEVELS.flatMap(cfg => Array.from({ length: SEEDS }, (_, i) => ({ cfg, s: i + 1, p: generate(cfg.level, seeded((i + 1) * 7919 + cfg.level)) })));
const puzzles = (seeds = SEEDS) => ALL.filter(x => x.s <= seeds);

/** Independent brute force: every route (as a list of circles) that follows the rule along lines, extended as far as it goes. */
function walk(p: Puzzle, visit: (route: number[]) => void) {
  const go = (route: number[]) => {
    visit(route);
    const want = nextNumber(p.rule, route.length);
    if (want === undefined) return;
    for (const u of p.adj[route[route.length - 1]]) if (p.labels[u] === want && !route.includes(u)) go([...route, u]);
  };
  p.labels.forEach((v, i) => v === p.rule.from && go([i]));
}

test("ten levels with the planned sizes", () => {
  expect(LEVELS.length).toBe(10);
  expect(MAX_LEVEL).toBe(10);
  LEVELS.forEach((l, i) => expect(l.level).toBe(i + 1));
  expect(LEVELS.map(l => l.nodes)).toEqual([12, 16, 20, 26, 32, 40, 48, 54, 56, 60]);
  expect(LEVELS.slice(0, 8).map(l => l.rules[0].n)).toEqual([5, 6, 7, 8, 9, 10, 12, 15]);
  for (let i = 1; i < 8; i++) expect(LEVELS[i].nodes).toBeGreaterThan(LEVELS[i - 1].nodes);
  // every level but the counting variants count up from 1 by one
  for (const l of LEVELS.slice(0, 8)) expect(l.rules).toEqual([{ from: 1, step: 1, n: l.rules[0].n }]);
  // level 9 counts down or in twos / fives, level 10 stays at 20 or counts in twos
  expect(LEVELS[8].rules.map(r => r.step).sort()).toEqual([-1, 2, 5]);
  expect(Math.max(...LEVELS[9].rules.map(r => r.n))).toBe(20);
  for (const b of BANDS) {
    expect(START_LEVELS[b]).toBeGreaterThanOrEqual(1);
    expect(START_LEVELS[b]).toBeLessThanOrEqual(MAX_LEVEL);
  }
  expect(START_LEVELS.tiny).toBe(1);
  expect(levelCfg(0).level).toBe(1);
  expect(levelCfg(99).level).toBe(10);
});

test("rules count in a clear sequence", () => {
  expect(seqOf({ from: 1, step: 1, n: 5 })).toEqual([1, 2, 3, 4, 5]);
  expect(seqOf({ from: 10, step: -1, n: 4 })).toEqual([10, 9, 8, 7]);
  expect(seqOf({ from: 5, step: 5, n: 3 })).toEqual([5, 10, 15]);
  expect(lastOf({ from: 2, step: 2, n: 12 })).toBe(24);
  expect(nextNumber({ from: 1, step: 1, n: 3 }, 3)).toBeUndefined();
});

test("circles never overlap and stay on the board", () => {
  for (const { cfg, p } of puzzles()) {
    expect(p.pts.length).toBe(cfg.nodes);
    expect(p.pts.every(q => inside(q, p.shape, p.r + 1))).toBe(true);
    let min = Infinity;
    for (let i = 0; i < p.pts.length; i++) for (let j = i + 1; j < p.pts.length; j++) min = Math.min(min, Math.hypot(p.pts[i][0] - p.pts[j][0], p.pts[i][1] - p.pts[j][1]));
    expect(min).toBeGreaterThanOrEqual(p.r * 2.5);
    expect(p.spread).toBeCloseTo(min, 6);
  }
});

test("lines never cross, never run through a circle, and the network is one piece", () => {
  for (const { p } of puzzles()) {
    const { pts, edges } = p;
    let crossing = 0, doubled = 0, close = 0;
    edges.forEach(([a, b], i) => {
      if (a >= b) doubled++;
      for (let j = i + 1; j < edges.length; j++) {
        const [c, d] = edges[j];
        if (crosses(pts[a], pts[b], pts[c], pts[d])) crossing++;
        if (a === c && b === d) doubled++;
      }
      for (let v = 0; v < pts.length; v++) if (v !== a && v !== b && segDist(pts[v], pts[a], pts[b]) <= p.r) close++;
    });
    expect([crossing, doubled, close]).toEqual([0, 0, 0]);
    const seen = new Set([0]);
    const todo = [0];
    while (todo.length) for (const u of p.adj[todo.pop()!]) if (!seen.has(u)) (seen.add(u), todo.push(u));
    expect(seen.size).toBe(pts.length);
    const mean = (2 * edges.length) / pts.length;
    expect(mean).toBeGreaterThan(2.4);
    expect(mean).toBeLessThan(4.6);
    expect(Math.min(...p.adj.map(a => a.length))).toBeGreaterThanOrEqual(1);
  }
});

test("lines are short: no line is longer than twice the spacing", () => {
  for (const { p } of puzzles(8)) expect(Math.max(...p.edges.map(([a, b]) => Math.hypot(p.pts[a][0] - p.pts[b][0], p.pts[a][1] - p.pts[b][1])))).toBeLessThanOrEqual(p.r * 2.7 * 1.9 + 1e-6);
});

test("the solution is a valid route and the only one", () => {
  for (const { p } of puzzles()) {
    const seq = seqOf(p.rule);
    expect(p.solution.length).toBe(p.rule.n);
    expect(new Set(p.solution).size).toBe(p.rule.n);
    p.solution.forEach((v, k) => {
      expect(p.labels[v]).toBe(seq[k]);
      if (k) expect(p.adj[p.solution[k - 1]]).toContain(v);
    });
    expect(countRoutes(p.adj, p.labels, p.rule)).toBe(1);
    expect(routes(p.adj, p.labels, p.rule)).toEqual([p.solution]);
    // an independent depth-first search finds exactly one complete route
    const complete: number[][] = [];
    walk(p, r => r.length === p.rule.n && complete.push(r));
    expect(complete).toEqual([p.solution]);
  }
});

test("every number of the rule occurs several times and nothing else but strays", () => {
  for (const { cfg, p } of puzzles()) {
    const seq = seqOf(p.rule);
    const cap = Math.ceil(cfg.nodes / p.rule.n) + 1;
    const counts = seq.map(v => p.labels.filter(l => l === v).length);
    for (const c of counts) {
      expect(c).toBeGreaterThanOrEqual(1);
      expect(c).toBeLessThanOrEqual(cap);
    }
    const strays = p.labels.filter(l => !seq.includes(l));
    if (Math.abs(p.rule.step) === 1) expect(strays.length).toBe(0);
    else expect(strays.length).toBeLessThanOrEqual(Math.ceil(cfg.nodes * 0.5));
    // a puzzle of the printed kind: each number shows up about nodes / N times
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    expect(mean).toBeGreaterThanOrEqual(1.5);
    expect(mean).toBeLessThanOrEqual(cap);
  }
});

test("wrong routes run deep before they end, but never reach the last number", () => {
  for (const { cfg, p } of puzzles()) {
    let deepest = 0;
    walk(p, route => {
      if (route.every((v, k) => v === p.solution[k])) return;
      expect(route.length).toBeLessThan(p.rule.n);
      deepest = Math.max(deepest, route.length);
    });
    expect(deepest).toBe(p.decoy);
    expect(deepest).toBeGreaterThanOrEqual(cfg.minDecoy);
    expect(deepest).toBeLessThanOrEqual(cfg.maxDecoy);
  }
});

test("levels 1 to 8 count 1..N with the planned counts and levels 9-10 vary the rule", () => {
  const steps = new Map<number, Set<string>>();
  for (const { cfg, p } of puzzles()) {
    if (cfg.level <= 8) {
      expect(p.rule.from).toBe(1);
      expect(p.rule.step).toBe(1);
      expect(p.rule.n).toBe(cfg.rules[0].n);
    }
    (steps.get(cfg.level) ?? steps.set(cfg.level, new Set()).get(cfg.level)!).add(`${p.rule.from}/${p.rule.step}/${p.rule.n}`);
  }
  expect(steps.get(9)!.size).toBe(3);
  expect(steps.get(10)!.size).toBe(3);
});

test("generation is seedable and fresh puzzles differ", () => {
  const a = generate(5, seeded(1)), b = generate(5, seeded(1)), c = generate(5, seeded(2));
  expect(a).toEqual(b);
  expect(c.labels).not.toEqual(a.labels);
});

test("touching circles: start, next, wrong, back", () => {
  const p = generate(3, seeded(11));
  const first = p.solution[0];
  // the first touch must hold the first number
  const non = p.labels.findIndex(v => v !== p.rule.from);
  expect(touch(p, [], non, true)).toBe("none");
  expect(touch(p, [], first, true)).toBe("start");
  let route = [first];
  for (let k = 1; k < p.rule.n; k++) {
    const v = p.solution[k];
    // a neighbour of the last circle with a wrong number is a mistake
    const last = route[route.length - 1];
    for (const u of p.adj[last]) if (u !== v && !route.includes(u)) expect(touch(p, route, u, false)).toBe(p.labels[u] === nextNumber(p.rule, route.length) ? "next" : "wrong");
    expect(touch(p, route, v, false)).toBe("next");
    expect(touch(p, route, last, false)).toBe("none");
    route = [...route, v];
  }
  expect(route).toEqual(p.solution);
  // stepping back: one circle by dragging, any earlier circle by a tap
  expect(touch(p, route, route[route.length - 2], false)).toBe("back");
  expect(touch(p, route, route[1], false)).toBe("none");
  expect(touch(p, route, route[1], true)).toBe("back");
  // a far circle is ignored, another first number replaces a lone start by a tap only
  const other = p.labels.findIndex((v, i) => v === p.rule.from && i !== first);
  expect(touch(p, [first], other, true)).toBe("start");
  expect(touch(p, [first], other, false)).toBe("none");
});

test("a dead end can be left by stepping back", () => {
  for (const { p } of puzzles(10)) {
    // follow the longest wrong route, then step back to the fork
    let wrong: number[] = [];
    walk(p, r => {
      if (r.length > wrong.length && !r.every((v, k) => v === p.solution[k])) wrong = r;
    });
    let route: number[] = [];
    for (const v of wrong) {
      route.length ? expect(touch(p, route, v, false)).toBe("next") : expect(touch(p, route, v, true)).toBe("start");
      route = [...route, v];
    }
    // no further circle is accepted: the route is stuck
    for (const u of p.adj[route[route.length - 1]]) if (!route.includes(u)) expect(touch(p, route, u, false)).toBe("wrong");
    expect(touch(p, route, route[route.length - 2], false)).toBe("back");
  }
});

test("the hint lights the next circle of the solution, or where the route left it", () => {
  const p = generate(4, seeded(5));
  expect(hintFor(p, [])).toBe(p.solution[0]);
  expect(hintFor(p, p.solution.slice(0, 3))).toBe(p.solution[3]);
  // off the solution after two circles: go back to the second one
  const fork = p.adj[p.solution[1]].find(u => !p.solution.includes(u) && p.labels[u] === nextNumber(p.rule, 2));
  if (fork !== undefined) expect(hintFor(p, [p.solution[0], p.solution[1], fork])).toBe(p.solution[1]);
  // a wrong start goes back to the right one
  const other = p.labels.findIndex((v, i) => v === p.rule.from && i !== p.solution[0]);
  if (other >= 0) expect(hintFor(p, [other])).toBe(p.solution[0]);
});

test("stars: mistakes, time and hints", () => {
  for (const level of [1, 5, 10]) {
    expect(starsForMistakes(0, level)).toBe(3);
    expect(starsForMistakes(1, level)).toBe(3); // the odd slip does not cost the third star
    expect(starsForMistakes(slipsAllowed(level) + 1, level)).toBe(2);
    expect(starsForMistakes(mistakeLimit(level), level)).toBe(2);
    expect(starsForMistakes(mistakeLimit(level) + 1, level)).toBe(1);
  }
  expect(mistakeLimit(10)).toBeGreaterThan(mistakeLimit(1));
  const par = parSeconds(10, 40, "adult");
  expect(timeScore(par, par / 2)).toBe(1);
  expect(timeScore(par, par * 4)).toBe(0);
  expect(starsForRound(0, par, par, 0, 6)).toBe(3);
  expect(starsForRound(0, par * 1.5, par, 0, 6)).toBe(3);
  expect(starsForRound(0, par * 2.3, par, 0, 6)).toBe(2);
  expect(starsForRound(0, par * 5, par, 0, 6)).toBe(1);
  expect(starsForRound(1, par, par, 0, 6)).toBe(3);
  expect(starsForRound(3, par, par, 0, 6)).toBe(2);
  expect(starsForRound(9, par, par, 0, 6)).toBe(1);
  expect(starsForRound(0, par, par, 1, 6)).toBe(2);
  expect(starsForRound(1, par, par, 3, 6)).toBe(2);
  expect(starsForRound(9, par, par, 3, 6)).toBe(1);
});

test("par grows with steps and circles and is scaled per age band", () => {
  expect(parSeconds(10, 40, "adult")).toBeGreaterThan(parSeconds(5, 40, "adult"));
  expect(parSeconds(10, 60, "adult")).toBeGreaterThan(parSeconds(10, 40, "adult"));
  expect(parSeconds(10, 40, "tiny")).toBeGreaterThan(parSeconds(10, 40, "kid"));
  expect(parSeconds(10, 40, "kid")).toBeGreaterThan(parSeconds(10, 40, "teen"));
  expect(parSeconds(10, 40, "teen")).toBeGreaterThan(parSeconds(10, 40, "adult"));
  // a quick adult round on the big board takes about a minute
  expect(parSeconds(20, 60, "adult")).toBeGreaterThan(40);
  expect(parSeconds(20, 60, "adult")).toBeLessThan(90);
});
