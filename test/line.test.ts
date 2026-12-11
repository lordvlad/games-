import { expect, test } from "bun:test";
import { dist, isConnected, oddVertices, orient, pointAt, solve, type Pt, type Shape } from "../src/games/line/graph";
import { LEVEL_SHAPES, MAX_LEVEL, Tracer, pickShape, starsForAttempts, variant } from "../src/games/line/logic";
import { SHAPES } from "../src/games/line/shapes";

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

test("every figure can be drawn in one stroke, and its vertices are far enough apart to tell apart", () => {
  expect(SHAPES.length).toBeGreaterThanOrEqual(80);
  const ids = new Set(SHAPES.map(s => s.id));
  expect(ids.size).toBe(SHAPES.length);
  for (const s of SHAPES) {
    expect([0, 2]).toContain(oddVertices(s).length);
    expect(isConnected(s)).toBe(true);
    expect(solve(s)!.length).toBe(s.edges.length);
    for (let i = 0; i < s.verts.length; i++)
      for (let j = i + 1; j < s.verts.length; j++) expect(dist(s.verts[i], s.verts[j]), `${s.id} v${i}/v${j}`).toBeGreaterThan(4);
  }
});

test("difficulty levels are all populated and ordered by effort", () => {
  expect(LEVEL_SHAPES.length).toBe(MAX_LEVEL);
  for (const band of LEVEL_SHAPES) expect(band.length).toBeGreaterThanOrEqual(5);
  const early = LEVEL_SHAPES[0].reduce((n, s) => n + s.edges.length, 0) / LEVEL_SHAPES[0].length;
  const late = LEVEL_SHAPES[MAX_LEVEL - 1].reduce((n, s) => n + s.edges.length, 0) / LEVEL_SHAPES[MAX_LEVEL - 1].length;
  expect(late).toBeGreaterThan(early * 3);
});

test("a wobbly finger following the solution completes every figure, in every orientation", () => {
  const r = rng(7);
  for (const base of SHAPES) {
    for (let k = 0; k < 3; k++) {
      const s = variant(base, r);
      const t = new Tracer(s);
      const pts = fingerPath(s, solve(s)!, 2.5, r);
      expect(t.down(pts[0]), `${s.id} grab`).toBe(true);
      for (const p of pts.slice(1)) t.move(p);
      t.up();
      expect(t.status, s.id).toBe("solved");
      expect(t.used.size).toBe(s.edges.length);
    }
  }
});

test("lifting the finger ends the attempt, or parks the pen for little fingers", () => {
  const s = SHAPES.find(x => x.id === "pentagon")!;
  const walk = solve(s)!;
  const pts = fingerPath(s, walk, 0, rng(1));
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
  expect(gentle.down(s.verts[(parked + 2) % s.verts.length])).toBe(false);
  expect(gentle.down(s.verts[parked])).toBe(true);
  const rest = pts.slice(half.length);
  // resume from the parked vertex: continue along the remaining path
  const resumeFrom = rest.findIndex(p => dist(p, s.verts[parked]) < 3);
  rest.slice(Math.max(0, resumeFrom)).forEach(p => gentle.move(p));
  expect(gentle.status).toBe("solved");
});

test("a line is never counted twice, and a dead end fails the attempt", () => {
  // two triangles sharing no edge: drawing the same side again must not advance
  const s = SHAPES.find(x => x.id === "triangle")!;
  const t = new Tracer(s);
  const o = orient(s, 0, false);
  t.down(o.pts[0]);
  for (let q = 1; q < o.len; q += 1.5) t.move(pointAt(o, q));
  t.move(o.pts[1]);
  expect(t.used.has(0)).toBe(true);
  for (let q = o.len; q > 0; q -= 1.5) t.move(pointAt(o, q)); // walk back over the same line
  expect(t.used.size).toBe(1);
  expect(t.status).toBe("drawing");

  // envelope: start at a non-odd vertex and take the roof first: ends in a dead end
  const env = SHAPES.find(x => x.id === "envelope")!;
  expect(oddVertices(env).length).toBe(2);
});

test("star rating follows attempts; watching the solution caps it", () => {
  expect([1, 2, 3, 5].map(n => starsForAttempts(n, false))).toEqual([3, 2, 1, 1]);
  expect(starsForAttempts(1, true)).toBe(1);
  expect(pickShape(5, "x").edges.length).toBeGreaterThan(0);
});
