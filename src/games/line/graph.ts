/** Geometry and graph helpers for "Line": a figure is a graph whose edges are curves; crossings that are not vertices are fine. */

export type Pt = readonly [number, number];

export interface Edge {
  a: number;
  b: number;
  /** Polyline from vertex a to vertex b. */
  pts: Pt[];
  len: number;
  /** SVG path data of `pts`. */
  d: string;
}

export interface Dot {
  x: number;
  y: number;
  r: number;
}

export interface Shape {
  id: string;
  verts: Pt[];
  edges: Edge[];
  /** Decoration that is not part of the stroke (an eye, a window). */
  dots: Dot[];
  /** Has an obvious "up": never rotated, only mirrored. */
  up: boolean;
}

export const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);

export function pathLength(pts: readonly Pt[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i]);
  return n;
}

export const pathData = (pts: readonly Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join("");

export function makeEdge(a: number, b: number, pts: Pt[]): Edge {
  return { a, b, pts, len: pathLength(pts), d: pathData(pts) };
}

/** An edge walked in a direction: points plus cumulative arc length. */
export interface Oriented {
  edge: number;
  rev: boolean;
  from: number;
  to: number;
  pts: Pt[];
  cum: number[];
  len: number;
}

export function orient(shape: Shape, edge: number, rev: boolean): Oriented {
  const e = shape.edges[edge];
  const pts = rev ? [...e.pts].reverse() : e.pts;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  return { edge, rev, from: rev ? e.b : e.a, to: rev ? e.a : e.b, pts, cum, len: cum[cum.length - 1] };
}

/** Point at arc length s along an oriented edge. */
export function pointAt(o: Oriented, s: number): Pt {
  if (s <= 0) return o.pts[0];
  if (s >= o.len) return o.pts[o.pts.length - 1];
  let i = 1;
  while (o.cum[i] < s) i++;
  const k = (s - o.cum[i - 1]) / (o.cum[i] - o.cum[i - 1] || 1);
  return [o.pts[i - 1][0] + (o.pts[i][0] - o.pts[i - 1][0]) * k, o.pts[i - 1][1] + (o.pts[i][1] - o.pts[i - 1][1]) * k];
}

/** Closest point of the oriented edge to p among arc lengths [lo, hi]: distance and arc length. Ties prefer the spot nearest `near`. */
export function project(o: Oriented, p: Pt, lo: number, hi: number, near: number): { d: number; s: number } {
  let best = { d: Infinity, s: near };
  let bestScore = Infinity;
  for (let i = 1; i < o.pts.length; i++) {
    if (o.cum[i] < lo || o.cum[i - 1] > hi) continue;
    const [ax, ay] = o.pts[i - 1];
    const [bx, by] = o.pts[i];
    const vx = bx - ax;
    const vy = by - ay;
    const l2 = vx * vx + vy * vy || 1;
    let k = ((p[0] - ax) * vx + (p[1] - ay) * vy) / l2;
    k = Math.max(0, Math.min(1, k));
    let s = o.cum[i - 1] + k * Math.sqrt(l2);
    s = Math.max(lo, Math.min(hi, s));
    const q = pointAt(o, s);
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    const score = d + 0.02 * Math.abs(s - near);
    if (score < bestScore) {
      bestScore = score;
      best = { d, s };
    }
  }
  return best;
}

export function degrees(shape: Shape): number[] {
  const deg = new Array(shape.verts.length).fill(0);
  for (const e of shape.edges) {
    deg[e.a]++;
    deg[e.b]++;
  }
  return deg;
}

export const oddVertices = (shape: Shape) => degrees(shape).flatMap((d, i) => (d % 2 ? [i] : []));

export function isConnected(shape: Shape): boolean {
  const seen = new Set([0]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of shape.edges) {
      if (seen.has(e.a) !== seen.has(e.b)) {
        seen.add(e.a).add(e.b);
        grew = true;
      }
    }
  }
  return seen.size === shape.verts.length;
}

/** One walk that uses every edge exactly once (Hierholzer). Starts at an odd vertex if there are any. Null if none exists. */
export function solve(shape: Shape): { edge: number; rev: boolean }[] | null {
  const odd = oddVertices(shape);
  if (odd.length !== 0 && odd.length !== 2) return null;
  if (!isConnected(shape)) return null;
  const adj: { edge: number; to: number; rev: boolean }[][] = shape.verts.map(() => []);
  shape.edges.forEach((e, i) => {
    adj[e.a].push({ edge: i, to: e.b, rev: false });
    adj[e.b].push({ edge: i, to: e.a, rev: true });
  });
  const used = new Set<number>();
  const out: { edge: number; rev: boolean }[] = [];
  const walk = (v: number, via: { edge: number; rev: boolean } | null) => {
    for (const step of adj[v]) {
      if (used.has(step.edge)) continue;
      used.add(step.edge);
      walk(step.to, step);
    }
    if (via) out.push(via);
  };
  walk(odd[0] ?? 0, null);
  return out.reverse();
}

/** How often edges cross away from their vertices; part of the difficulty estimate. */
export function crossings(shape: Shape): number {
  const segs: [Pt, Pt, number][] = [];
  shape.edges.forEach((e, i) => {
    for (let k = 1; k < e.pts.length; k++) segs.push([e.pts[k - 1], e.pts[k], i]);
  });
  const hit = (p: Pt, q: Pt, r: Pt, s: Pt) => {
    const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
    if (Math.abs(d) < 1e-9) return false;
    const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
    const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
    return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
  };
  let n = 0;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (hit(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) n++;
  return n;
}
