import { expect, test } from "bun:test";
import { dist, isConnected, oddVertices, orient, pointAt, solve, type Pt, type Shape } from "../src/games/line/graph";
import { MAX_LEVEL, Tracer, levelShapes, pickShape, starsForAttempts, variant } from "../src/games/line/logic";
import { allShapes } from "../src/games/line/shapes";

const SHAPES = allShapes();
const byId = (id: string) => SHAPES.find(x => x.id === id)!;

/** Small deterministic generator so noisy "fingers" are repeatable. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Pointer samples that follow the solution walk, wobbling a little like a finger. */
function fingerPath(shape: Shape, walk: { edge: number; rev: boolean }[], noise: number, r: () => number): Pt[] {
  const out: Pt[] = [shape.verts[orient(shape, walk[0].edge, walk[0].rev).from]];
  for (const w of walk) {
    const o = orient(shape, w.edge, w.rev);
    for (let s = 1.5; s < o.len; s += 1.5) {
      const q = pointAt(o, s);
      out.push([q[0] + (r() - 0.5) * 2 * noise, q[1] + (r() - 0.5) * 2 * noise]);
    }
    out.push(o.pts[o.pts.length - 1]);
  }
  return out;
}

test("every figure can be drawn in one stroke, and its vertices are far enough apart for a finger", () => {
  expect(SHAPES.length).toBeGreaterThanOrEqual(100);
  const ids = new Set(SHAPES.map(s => s.id));
  expect(ids.size).toBe(SHAPES.length);
  for (const s of SHAPES) {
    expect([0, 2]).toContain(oddVertices(s).length);
    expect(isConnected(s)).toBe(true);
    expect(solve(s)!.length).toBe(s.edges.length);
    for (let i = 0; i < s.verts.length; i++)
      for (let j = i + 1; j < s.verts.length; j++) expect(dist(s.verts[i], s.verts[j]), `${s.id} v${i}/v${j}`).toBeGreaterThan(7);
  }
});

test("difficulty levels are all populated and ordered by effort", () => {
  const bands = levelShapes();
  expect(bands.length).toBe(MAX_LEVEL);
  for (const band of bands) expect(band.length).toBeGreaterThanOrEqual(5);
  const early = bands[0].reduce((n, s) => n + s.edges.length, 0) / bands[0].length;
  const late = bands[MAX_LEVEL - 1].reduce((n, s) => n + s.edges.length, 0) / bands[MAX_LEVEL - 1].length;
  expect(late).toBeGreaterThan(early * 3);
});

test("a wobbly finger following the solution completes every figure, in every orientation", () => {
  const r = rng(7);
  for (const base of SHAPES) {
    for (let k = 0; k < 3; k++) {
      const s = variant(base, r);
      const t = new Tracer(s);
      const pts = fingerPath(s, solve(s)!, 1.5, r);
      expect(t.down(pts[0]), `${s.id} grab`).toBe(true);
      for (const p of pts.slice(1)) t.move(p);
      t.up();
      expect(t.status, s.id).toBe("solved");
      expect(t.used.size).toBe(s.edges.length);
    }
  }
});

test("lifting the finger ends the attempt, or parks the pen for little fingers", () => {
  const s = byId("nikolaus");
  const pts = fingerPath(s, solve(s)!, 0, rng(1));
  const half = pts.slice(0, Math.floor(pts.length / 2));
  const strict = new Tracer(s);
  strict.down(half[0]);
  half.slice(1).forEach(p => strict.move(p));
  strict.up();
  expect(strict.status).toBe("failed");

  const gentle = new Tracer(s, true);
  gentle.down(half[0]);
  half.slice(1).forEach(p => gentle.move(p));
  gentle.up();
  expect(gentle.status).toBe("idle");
  const parked = gentle.cur!;
  const far = s.verts.reduce((best, v, i) => (dist(v, s.verts[parked]) > dist(s.verts[best], s.verts[parked]) ? i : best), 0);
  expect(gentle.down(s.verts[far])).toBe(false);
  expect(gentle.down(s.verts[parked])).toBe(true);
  pts.slice(half.length - 1).forEach(p => gentle.move(p));
  expect(gentle.status).toBe("solved");
});

test("an outline can be started anywhere on its line and must be closed there", () => {
  const s = byId("heart");
  expect(s.edges.length).toBe(1);
  const o = orient(s, 0, false);
  const start = o.len * 0.3;
  const path: Pt[] = [];
  for (let q = start; q < o.len; q += 1.5) path.push(pointAt(o, q));
  for (let q = 0; q <= start; q += 1.5) path.push(pointAt(o, q));
  path.push(pointAt(o, start));
  const t = new Tracer(s);
  expect(t.down(path[0])).toBe(true);
  path.slice(1, -20).forEach(p => t.move(p));
  expect(t.status).toBe("drawing");
  path.slice(-20).forEach(p => t.move(p));
  expect(t.status).toBe("solved");
  t.reset();
  expect(t.shape).toBe(s);
});

test("a line is never counted twice", () => {
  const s = byId("letter");
  const t = new Tracer(s);
  const walk = solve(s)!;
  const o = orient(s, walk[0].edge, walk[0].rev);
  t.down(o.pts[0]);
  for (let q = 1; q < o.len; q += 1.5) t.move(pointAt(o, q));
  t.move(o.pts[o.pts.length - 1]);
  expect(t.used.size).toBe(1);
  for (let q = o.len; q > 0; q -= 1.5) t.move(pointAt(o, q)); // back over the same line
  expect(t.used.size).toBe(1);
  expect(t.status).toBe("drawing");
});

test("a second attempt is free, 3-4 attempts earn 2 stars, 5+ one; watching the solution caps it", () => {
  expect([1, 2, 3, 4, 5, 8].map(n => starsForAttempts(n, false))).toEqual([3, 3, 2, 2, 1, 1]);
  expect(starsForAttempts(1, true)).toBe(1);
  expect(pickShape(5, "x").edges.length).toBeGreaterThan(0);
});
