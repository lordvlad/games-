import { makeEdge, type Dot, type Edge, type Pt, type Shape } from "./graph";

/** Authoring helpers: shapes are drawn in any coordinate frame and normalised to fit [10,90]. */

const rad = (deg: number) => (deg * Math.PI) / 180;
export const polar = (cx: number, cy: number, r: number, deg: number): Pt => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];

export function quadPts(p0: Pt, c: Pt, p1: Pt, n = 24): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]] as Pt;
  });
}

export function cubicPts(p0: Pt, c1: Pt, c2: Pt, p1: Pt, n = 36): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const k0 = u * u * u;
    const k1 = 3 * u * u * t;
    const k2 = 3 * u * t * t;
    const k3 = t * t * t;
    return [k0 * p0[0] + k1 * c1[0] + k2 * c2[0] + k3 * p1[0], k0 * p0[1] + k1 * c1[1] + k2 * c2[1] + k3 * p1[1]] as Pt;
  });
}

/** Circle arc from angle deg0 to deg1 (either direction). */
export function arcPts(cx: number, cy: number, r: number, deg0: number, deg1: number): Pt[] {
  const n = Math.max(4, Math.ceil(Math.abs(deg1 - deg0) / 6));
  return Array.from({ length: n + 1 }, (_, i) => polar(cx, cy, r, deg0 + ((deg1 - deg0) * i) / n));
}

/** Edge spec: [a,b] line, [a,b,qx,qy] quadratic, [a,b,c1x,c1y,c2x,c2y] cubic, or explicit points. */
export type E = readonly number[] | { a: number; b: number; pts: Pt[] };

interface Raw {
  verts: Pt[];
  edges: { a: number; b: number; pts: Pt[] }[];
  dots: Dot[];
}

function edgeOf(verts: Pt[], e: E): { a: number; b: number; pts: Pt[] } {
  if ("pts" in e) return e;
  const s = e as readonly number[];
  const [a, b] = s;
  const p0 = verts[a];
  const p1 = verts[b];
  if (s.length === 2) return { a, b, pts: [p0, p1] };
  if (s.length === 4) return { a, b, pts: quadPts(p0, [s[2], s[3]], p1) };
  return { a, b, pts: cubicPts(p0, [s[2], s[3]], [s[4], s[5]], p1) };
}

function finish(id: string, raw: Raw, up: boolean): Shape {
  const all = raw.edges.flatMap(e => e.pts);
  const xs = all.map(p => p[0]);
  const ys = all.map(p => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = 78 / Math.max(x1 - x0, y1 - y0, 1e-6);
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const f = (p: Pt): Pt => [50 + (p[0] - mx) * k, 50 + (p[1] - my) * k];
  const edges: Edge[] = raw.edges.map(e => makeEdge(e.a, e.b, e.pts.map(f)));
  return {
    id,
    verts: raw.verts.map(f),
    edges,
    dots: raw.dots.map(d => ({ x: f([d.x, d.y])[0], y: f([d.x, d.y])[1], r: d.r * k })),
    up,
  };
}

export function make(id: string, verts: Pt[], es: E[], opts: { dots?: Dot[]; up?: boolean } = {}): Shape {
  return finish(id, { verts, edges: es.map(e => edgeOf(verts, e)), dots: opts.dots ?? [] }, opts.up ?? false);
}

export const ngonPts = (n: number, r = 40, rot = -90): Pt[] => Array.from({ length: n }, (_, i) => polar(50, 50, r, rot + (360 * i) / n));

export const poly = (id: string, pts: Pt[], opts: { dots?: Dot[]; up?: boolean } = {}) => make(id, pts, pts.map((_, i) => [i, (i + 1) % pts.length]), opts);

/** {n/k} star polygon drawn as one closed path through its n tips; crossings are not vertices. */
export const starPoly = (id: string, n: number, k: number, rot = -90) => {
  const pts = ngonPts(n, 40, rot);
  return make(id, pts, pts.map((_, i) => [i, (i + k) % n]));
};

/** Every pair of n tips joined: a complete graph, drawable when n is odd. */
export const complete = (id: string, n: number) => {
  const pts = ngonPts(n);
  const es: number[][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) es.push([i, j]);
  return make(id, pts, es);
};

/** n tips on a circle, the circle itself in n arcs, and a star {n/k} of chords inside. */
export const starInCircle = (id: string, n: number, k: number) => {
  const pts = ngonPts(n);
  const es: E[] = pts.map((_, i) => [i, (i + k) % n]);
  for (let i = 0; i < n; i++) es.push({ a: i, b: (i + 1) % n, pts: arcPts(50, 50, 40, -90 + (360 * i) / n, -90 + (360 * (i + 1)) / n) });
  return make(id, pts, es);
};

/** A regular polygon inscribed in its circle: each side doubled by an arc. */
export const polyInCircle = (id: string, n: number) => starInCircle(id, n, 1);

/** n petals as closed loops through one centre vertex. */
export const flower = (id: string, n: number, spread = 0.5, reach = 1.3, rot = -90) => {
  const verts: Pt[] = [[50, 50]];
  const es: E[] = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (360 * i) / n;
    const sp = (spread * 180) / Math.PI;
    const c1 = polar(50, 50, reach * 40, a - sp);
    const c2 = polar(50, 50, reach * 40, a + sp);
    es.push([0, 0, c1[0], c1[1], c2[0], c2[1]]);
  }
  return make(id, verts, es);
};

/** Lines cut wherever they meet (also at T-junctions): vertices appear at every crossing. */
export function lines(id: string, segs: [Pt, Pt][], up = false): Shape {
  const cuts: number[][] = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const [p, q] = segs[i];
      const [r, s] = segs[j];
      const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
      if (Math.abs(d) < 1e-9) continue;
      const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
      const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
      const eps = 1e-6;
      if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) continue;
      cuts[i].push(Math.min(1, Math.max(0, t)));
      cuts[j].push(Math.min(1, Math.max(0, u)));
    }
  const verts: Pt[] = [];
  const ids = new Map<string, number>();
  const vid = (p: Pt) => {
    const key = `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
    let v = ids.get(key);
    if (v === undefined) {
      v = verts.length;
      verts.push(p);
      ids.set(key, v);
    }
    return v;
  };
  const edges: { a: number; b: number; pts: Pt[] }[] = [];
  segs.forEach(([p, q], i) => {
    const ts = [...new Set(cuts[i].map(t => Math.round(t * 1e6)))].sort((x, y) => x - y).map(t => t / 1e6);
    for (let k = 1; k < ts.length; k++) {
      const at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const a = vid(at(ts[k - 1]));
      const b = vid(at(ts[k]));
      if (a !== b) edges.push({ a, b, pts: [verts[a], verts[b]] });
    }
  });
  return finish(id, { verts, edges, dots: [] }, up);
}

/** Circles cut at their intersections: Venn diagrams, ring chains, the flower of life. */
export function circles(id: string, cs: [number, number, number][], up = false): Shape {
  const verts: Pt[] = [];
  const ids = new Map<string, number>();
  const vid = (p: Pt) => {
    const key = `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
    let v = ids.get(key);
    if (v === undefined) {
      v = verts.length;
      verts.push(p);
      ids.set(key, v);
    }
    return v;
  };
  const edges: { a: number; b: number; pts: Pt[] }[] = [];
  cs.forEach(([cx, cy, r], i) => {
    const hits: number[] = [];
    cs.forEach(([ox, oy, or], j) => {
      if (i === j) return;
      const d = Math.hypot(ox - cx, oy - cy);
      if (d >= r + or - 1e-6 || d <= Math.abs(r - or) + 1e-6) return;
      const a = (r * r - or * or + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, r * r - a * a));
      const base = Math.atan2(oy - cy, ox - cx);
      const off = Math.atan2(h, a);
      for (const ang of [base + off, base - off]) hits.push(((ang * 180) / Math.PI + 720) % 360);
    });
    const angs = [...new Set(hits.map(a => Math.round(a * 1000)))].sort((x, y) => x - y).map(a => a / 1000);
    angs.forEach((a0, k) => {
      let a1 = angs[(k + 1) % angs.length];
      if (a1 <= a0) a1 += 360;
      const pts = arcPts(cx, cy, r, a0, a1);
      edges.push({ a: vid(pts[0]), b: vid(pts[pts.length - 1]), pts });
    });
  });
  return finish(id, { verts, edges, dots: [] }, up);
}

/** A polygon, then the polygon through the midpoints of its sides, and so on `depth` times. */
export function nested(id: string, n: number, depth: number, up = false): Shape {
  let ring = ngonPts(n);
  const segs: [Pt, Pt][] = [];
  for (let d = 0; d < depth; d++) {
    ring.forEach((p, i) => segs.push([p, ring[(i + 1) % n]]));
    ring = ring.map((p, i) => [(p[0] + ring[(i + 1) % n][0]) / 2, (p[1] + ring[(i + 1) % n][1]) / 2] as Pt);
  }
  return lines(id, segs, up);
}

/** Sierpinski triangle after `level` subdivisions. */
export function sierpinski(id: string, level: number): Shape {
  const tri = ngonPts(3);
  const segs: [Pt, Pt][] = tri.map((p, i) => [p, tri[(i + 1) % 3]]);
  const rec = (t: Pt[], l: number) => {
    if (l === 0) return;
    const m = t.map((p, i) => [(p[0] + t[(i + 1) % 3][0]) / 2, (p[1] + t[(i + 1) % 3][1]) / 2] as Pt);
    m.forEach((p, i) => segs.push([p, m[(i + 1) % 3]]));
    rec([t[0], m[0], m[2]], l - 1);
    rec([t[1], m[1], m[0]], l - 1);
    rec([t[2], m[2], m[1]], l - 1);
  };
  rec(tri, level);
  return lines(id, segs, true);
}

/** A closed curve from a parametric function: one loop edge on one vertex. */
export function curve(id: string, f: (t: number) => Pt, turns = 1, n = 160): Shape {
  const pts = Array.from({ length: n + 1 }, (_, i) => f((2 * Math.PI * turns * i) / n));
  pts[n] = pts[0];
  return finish(id, { verts: [pts[0]], edges: [{ a: 0, b: 0, pts }], dots: [] }, false);
}
