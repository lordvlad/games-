import { expect, test } from "bun:test";
import { BUDDIES, cellX, cellY, distances, E, generate, gridFor, head, LEVELS, loopCount, movePen, N, neighbours, newPen, parSeconds, penPoint, runScore, S, seeded, shortestPath, starsForRun, tourLength, W, type Maze, type Pen } from "../src/games/maze/logic";

const ASPECTS = [1, 1.4, 2, 2.5];
const SEEDS = [1, 2, 3, 4, 5, 6];

function* mazes() {
  for (const cfg of LEVELS) for (const aspect of ASPECTS) for (const seed of SEEDS) yield { cfg, aspect, seed, m: generate(cfg, seeded(seed * 1000 + cfg.level), aspect) };
}

test("grid shape follows the level's size and the screen's aspect", () => {
  for (const cfg of LEVELS) for (const aspect of ASPECTS) {
    const { cols, rows } = gridFor(cfg.cells, aspect);
    expect(cols).toBeGreaterThanOrEqual(rows);
    expect(Math.abs(cols * rows - cfg.cells) / cfg.cells).toBeLessThan(0.25);
  }
  expect(gridFor(12, 1.4)).toEqual({ cols: 4, rows: 3 });
  expect(gridFor(220, 1)).toEqual({ cols: 15, rows: 15 });
});

test("difficulty rises: bigger grids, more loops and stars, and the longest route grows", () => {
  for (let i = 1; i < LEVELS.length; i++) {
    expect(LEVELS[i].cells).toBeGreaterThan(LEVELS[i - 1].cells);
    expect(LEVELS[i].loops).toBeGreaterThanOrEqual(LEVELS[i - 1].loops);
    expect(LEVELS[i].stars).toBeGreaterThanOrEqual(LEVELS[i - 1].stars);
    expect(LEVELS[i].bias).toBeGreaterThan(LEVELS[i - 1].bias);
  }
  expect(LEVELS.length).toBe(10);
  expect(LEVELS[0].stars + LEVELS[0].loops).toBe(0);
  const avg = (lv: number) => {
    const runs = SEEDS.map(s => generate(LEVELS[lv - 1], seeded(s), 1.4).optimal);
    return runs.reduce((a, b) => a + b, 0) / runs.length;
  };
  expect(avg(10)).toBeGreaterThan(avg(5));
  expect(avg(5)).toBeGreaterThan(avg(1));
});

test("every maze is connected, walled all around, with symmetric openings", () => {
  for (const { cfg, m } of mazes()) {
    const n = m.cols * m.rows;
    expect(distances(m, [m.start]).dist.every(d => d >= 0)).toBe(true);
    for (let c = 0; c < n; c++) {
      const x = cellX(m, c), y = cellY(m, c);
      if (x === 0) expect(m.open[c] & W).toBe(0);
      if (x === m.cols - 1) expect(m.open[c] & E).toBe(0);
      if (y === 0) expect(m.open[c] & N).toBe(0);
      if (y === m.rows - 1) expect(m.open[c] & S).toBe(0);
      for (const nb of neighbours(m, c)) expect(neighbours(m, nb)).toContain(c);
    }
    // a spanning tree plus exactly the loops the level asks for
    expect(loopCount(m)).toBe(cfg.loops);
  }
});

test("shortest path is shortest: compared with exhaustive search on small mazes", () => {
  const longest = (m: Maze) => {
    let best = Infinity;
    const seen = new Set<number>([m.start]);
    const dfs = (c: number, len: number) => {
      if (len >= best) return;
      if (c === m.goal) { best = len; return; }
      for (const n of neighbours(m, c)) {
        if (seen.has(n)) continue;
        seen.add(n);
        dfs(n, len + 1);
        seen.delete(n);
      }
    };
    dfs(m.start, 0);
    return best;
  };
  for (const cfg of LEVELS.slice(0, 5)) for (const seed of SEEDS) {
    const m = generate({ ...cfg, stars: 0 }, seeded(seed), 1.4);
    const path = shortestPath(m, m.start, m.goal);
    expect(path[0]).toBe(m.start);
    expect(path[path.length - 1]).toBe(m.goal);
    path.slice(1).forEach((c, i) => expect(neighbours(m, path[i])).toContain(c));
    expect(path.length - 1).toBe(longest(m));
  }
});

test("start and goal are far apart, even with loops", () => {
  for (const { m } of mazes()) {
    const d = distances(m, [m.start]).dist[m.goal];
    expect(d).toBeGreaterThanOrEqual(Math.max(m.cols, m.rows) + Math.min(m.cols, m.rows) - 2 > 5 ? 5 : 3);
    expect(d).toBeGreaterThanOrEqual(0.7 * Math.max(m.cols, m.rows));
    expect(m.start).not.toBe(m.goal);
  }
});

test("a loop gives a second route over part of the solution", () => {
  for (const cfg of LEVELS.filter(l => l.loops > 0)) for (const seed of SEEDS) {
    const m = generate({ ...cfg, stars: 0 }, seeded(seed), 1.4);
    const way = shortestPath(m, m.start, m.goal);
    // closing any single passage of the shortest way must leave a way round for at least one of them
    const bypass = way.slice(1).some((to, i) => {
      const from = way[i];
      const open = m.open.slice();
      const back = to === from + 1 ? [E, W] : to === from - 1 ? [W, E] : to === from + m.cols ? [S, N] : [N, S];
      open[from] &= ~back[0];
      open[to] &= ~back[1];
      return distances({ ...m, open }, [m.start]).dist[m.goal] >= 0;
    });
    expect(bypass).toBe(true);
  }
});

test("stars are reachable, distinct, off the straight way, and counted into the optimal tour", () => {
  for (const { cfg, m } of mazes()) {
    expect(m.items.length).toBe(cfg.stars);
    expect(new Set(m.items).size).toBe(cfg.stars);
    const way = shortestPath(m, m.start, m.goal);
    const from = distances(m, [m.start]).dist;
    for (const c of m.items) {
      expect(from[c]).toBeGreaterThan(0);
      expect(c).not.toBe(m.goal);
      expect(way).not.toContain(c);
    }
    expect(m.optimal).toBe(tourLength(m));
    expect(m.optimal).toBeGreaterThanOrEqual(way.length - 1 + (cfg.stars ? 2 : 0));
  }
});

test("optimal tour on a hand-made corridor: star behind the start costs a round trip", () => {
  // 0 1 2 3 4 in a row, start in the middle, star at one end, goal at the other.
  const open = new Uint8Array([E, E | W, E | W, E | W, W]);
  const m: Maze = { cols: 5, rows: 1, open, start: 2, goal: 4, items: [0], optimal: 0 };
  expect(tourLength(m)).toBe(2 + 4);
  expect(tourLength({ ...m, items: [] })).toBe(2);
});

/** Squared-free distance from a point to a segment. */
const toSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
  const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2)));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
};

/** Every wall of the maze, border included, as a line segment in room units. */
function wallSegments(m: Maze) {
  const segs: [number, number, number, number][] = [];
  for (let c = 0; c < m.cols * m.rows; c++) {
    const x = cellX(m, c), y = cellY(m, c);
    if (!(m.open[c] & N)) segs.push([x, y, x + 1, y]);
    if (!(m.open[c] & W)) segs.push([x, y, x, y + 1]);
    if (y === m.rows - 1) segs.push([x, y + 1, x + 1, y + 1]);
    if (x === m.cols - 1) segs.push([x + 1, y, x + 1, y + 1]);
  }
  return segs;
}

function checkPen(m: Maze, pen: Pen, walls: [number, number, number, number][]) {
  for (let i = 1; i < pen.path.length; i++) expect(neighbours(m, pen.path[i - 1])).toContain(pen.path[i]);
  const p = penPoint(m, pen);
  for (const [a, b, c, d] of walls) expect(toSegment(p.x, p.y, a, b, c, d)).toBeGreaterThan(0.29);
}

test("the pen never crosses or touches a wall, whatever the finger does", () => {
  for (const cfg of [LEVELS[0], LEVELS[3], LEVELS[6], LEVELS[9]]) for (const seed of [1, 2, 3]) {
    const m = generate(cfg, seeded(seed), 1.4);
    const walls = wallSegments(m);
    const rng = seeded(seed + 99);
    let pen = newPen(m);
    let fx = m.cols / 2, fy = m.rows / 2;
    for (let i = 0; i < 400; i++) {
      // mostly small wobbles, sometimes a flick across the whole board or off its edge
      if (rng() < 0.15) { fx = rng() * (m.cols + 2) - 1; fy = rng() * (m.rows + 2) - 1; }
      else { fx += (rng() - 0.5) * 1.6; fy += (rng() - 0.5) * 1.6; }
      pen = movePen(m, pen, fx, fy).pen;
      checkPen(m, pen, walls);
    }
  }
});

test("finger exactly on a wall or room boundary does not make the pen flicker", () => {
  const m = generate(LEVELS[2], seeded(5), 1.4);
  let pen = newPen(m);
  const walk = shortestPath(m, m.start, m.goal);
  // go to the boundary between the first two rooms of the way, then jitter around it
  const a = walk[0], b = walk[1];
  const bx = (cellX(m, a) + cellX(m, b)) / 2 + 0.5, by = (cellY(m, a) + cellY(m, b)) / 2 + 0.5;
  pen = movePen(m, pen, bx, by).pen;
  let steps = 0;
  for (let i = 0; i < 50; i++) steps += movePen(m, pen, bx + (i % 2 ? 0.03 : -0.03), by + (i % 2 ? -0.03 : 0.03)).walked.length;
  expect(steps).toBeLessThanOrEqual(0);
});

test("a sloppy finger following the solution walks it exactly, and reaches the goal", () => {
  for (const cfg of LEVELS.slice(0, 3)) for (const seed of SEEDS) {
    const m = generate(cfg, seeded(seed + 10), 1.4);
    const way = shortestPath(m, m.start, m.goal);
    const rng = seeded(seed);
    let pen = newPen(m);
    let wrong = 0;
    for (let i = 1; i < way.length; i++) {
      const [x0, y0] = [cellX(m, way[i - 1]) + 0.5, cellY(m, way[i - 1]) + 0.5];
      const [x1, y1] = [cellX(m, way[i]) + 0.5, cellY(m, way[i]) + 0.5];
      for (let k = 1; k <= 10; k++) {
        const f = k / 10;
        // up to 0.3 of a room off the centre line, i.e. well inside the corridor but also pressing on its walls
        const r = movePen(m, pen, x0 + (x1 - x0) * f + (rng() - 0.5) * 0.6, y0 + (y1 - y0) * f + (rng() - 0.5) * 0.6);
        pen = r.pen;
        wrong += r.walked.filter(w => !w.back && !way.includes(w.cell)).length;
      }
    }
    expect(wrong).toBe(0);
    expect(head(pen)).toBe(m.goal);
    expect(pen.path).toEqual(way);
  }
});

test("pushing against a wall leaves the pen in its room; backing away steps back over the trail", () => {
  const open = new Uint8Array([E, E | W, W]); // 3 rooms in a row, no way up or down
  const m: Maze = { cols: 3, rows: 1, open, start: 0, goal: 2, items: [], optimal: 2 };
  let r = movePen(m, newPen(m), 0.5, -3);
  expect(r.pen.path).toEqual([0]);
  expect(r.gap).toBeGreaterThan(0.7);
  r = movePen(m, r.pen, 2.5, 0.5);
  expect(r.pen.path).toEqual([0, 1, 2]);
  expect(r.walked.map(w => w.back)).toEqual([false, false]);
  r = movePen(m, r.pen, 0.5, 0.5);
  expect(r.pen.path).toEqual([0]);
  expect(r.walked.map(w => w.back)).toEqual([true, true]);
});

test("par grows with the maze and slows for younger players; stars follow time and detours", () => {
  const cfg = LEVELS[5];
  expect(parSeconds(cfg, 30, "tiny")).toBeGreaterThan(parSeconds(cfg, 30, "kid"));
  expect(parSeconds(cfg, 30, "kid")).toBeGreaterThan(parSeconds(cfg, 30, "adult"));
  expect(parSeconds(LEVELS[9], 80, "adult")).toBeGreaterThan(parSeconds(LEVELS[0], 6, "adult") * 5);
  const par = parSeconds(cfg, 30, "kid");
  expect(starsForRun(par, par * 0.5, 30, 30)).toBe(3);
  expect(starsForRun(par, par * 1.3, 30, 30)).toBe(3);
  // time is minor: up to twice par is free, a slow but clean solve is no worse than 2 stars until far over par
  expect(starsForRun(par, par * 1.9, 30, 30)).toBe(3);
  expect(starsForRun(par, par * 3, 30, 30)).toBe(2);
  expect(starsForRun(par, par * 6, 30, 30)).toBe(1);
  // quick but wandering into dead ends: a few extra steps are free, doubling the tour still earns 3 stars
  expect(starsForRun(par, par, 30, 39)).toBe(3);
  expect(starsForRun(par, par, 30, 60)).toBe(3);
  expect(starsForRun(par, par, 30, 80)).toBe(2);
  expect(starsForRun(par, par, 30, 150)).toBe(1);
  expect(runScore(par, par, 30, 20)).toBe(1);
});

test("buddies are distinct emoji pairs", () => {
  expect(new Set(BUDDIES.flat()).size).toBe(BUDDIES.length * 2);
});
