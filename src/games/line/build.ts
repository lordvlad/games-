import { dist, makeEdge, pathLength, type Dot, type Pt, type Shape } from "./graph";

/**
 * Authoring for Line figures. A figure is drawn as free strokes (SVG path data or point lists) in a 100x100 box;
 * `fig` turns them into a graph: wherever strokes cross, touch or end on each other becomes a vertex, and plain bends
 * are not vertices. Stroke ends within SNAP of another stroke are joined to it, so hand-written coordinates need not be exact.
 */

const rad = (deg: number) => (deg * Math.PI) / 180;
export const polar = (cx: number, cy: number, r: number, deg: number): Pt => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];

function quadPts(p0: Pt, c: Pt, p1: Pt, n = 16): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]] as Pt;
  });
}

function cubicPts(p0: Pt, c1: Pt, c2: Pt, p1: Pt, n = 24): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return [k[0] * p0[0] + k[1] * c1[0] + k[2] * c2[0] + k[3] * p1[0], k[0] * p0[1] + k[1] * c1[1] + k[2] * c2[1] + k[3] * p1[1]] as Pt;
  });
}

/** SVG path data (absolute M L H V Q C Z) or a point list; a stroke that ends where it starts is closed. */
export type Stroke = string | Pt[];

function parse(d: string): Pt[][] {
  const tok = d.match(/[MLHVQCZ]|-?\d*\.?\d+/gi) ?? [];
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  let p: Pt = [0, 0];
  let start: Pt = [0, 0];
  let cmd = "";
  let i = 0;
  const num = () => Number(tok[i++]);
  const pt = (): Pt => [num(), num()];
  const flush = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  while (i < tok.length) {
    if (/[a-z]/i.test(tok[i])) cmd = tok[i++].toUpperCase();
    if (cmd === "M") {
      flush();
      p = start = pt();
      cur = [p];
      cmd = "L";
    } else if (cmd === "L") cur.push((p = pt()));
    else if (cmd === "H") cur.push((p = [num(), p[1]]));
    else if (cmd === "V") cur.push((p = [p[0], num()]));
    else if (cmd === "Q") {
      const c = pt();
      const e = pt();
      cur.push(...quadPts(p, c, e).slice(1));
      p = e;
    } else if (cmd === "C") {
      const c1 = pt();
      const c2 = pt();
      const e = pt();
      cur.push(...cubicPts(p, c1, c2, e).slice(1));
      p = e;
    } else if (cmd === "Z") {
      if (dist(p, start) > 1e-9) cur.push(start);
      flush();
      p = start;
      cur = [start];
      cmd = "";
    } else throw new Error(`bad path data: ${d}`);
  }
  flush();
  return out;
}

/** Closed ellipse starting at angle `start` (degrees, 0 = right, 90 = down), optionally turned by `rot`. */
export function ellipse(cx: number, cy: number, rx: number, ry = rx, start = -90, rot = 0, n = 72): Pt[] {
  const r = rad(rot);
  const pts = Array.from({ length: n }, (_, i) => {
    const a = rad(start + (360 * i) / n);
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    return [cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)] as Pt;
  });
  pts.push(pts[0]);
  return pts;
}
export const circle = (cx: number, cy: number, r: number, start = -90) => ellipse(cx, cy, r, r, start);

/** A leaf/petal/flame loop that starts and ends at (x, y) and points towards `deg`. */
export function petal(x: number, y: number, deg: number, len: number, width = 0.45): Pt[] {
  const p: Pt = [x, y];
  const tip = polar(x, y, len, deg);
  const w = (width * 180) / Math.PI;
  return [...quadPts(p, polar(x, y, len * 0.7, deg - w), tip), ...quadPts(tip, polar(x, y, len * 0.7, deg + w), p).slice(1)];
}

/** Closed star outline with n points. */
export function starPts(cx: number, cy: number, rOut: number, rIn: number, n = 5, rot = -90): Pt[] {
  const pts = Array.from({ length: 2 * n }, (_, i) => polar(cx, cy, i % 2 ? rIn : rOut, rot + (180 * i) / n));
  pts.push(pts[0]);
  return pts;
}

/** Open spiral from the centre out to radius r, ending at angle endDeg. */
export function spiral(cx: number, cy: number, r: number, turns: number, endDeg: number): Pt[] {
  const n = Math.ceil(48 * turns);
  return Array.from({ length: n + 1 }, (_, i) => polar(cx, cy, (r * i) / n, endDeg - 360 * turns * (1 - i / n)));
}

const SNAP = 2.5;
const SNAP_LOOP = 1;
const MERGE = 1.2;

interface Poly {
  pts: Pt[];
  closed: boolean;
  /** Where the stroke is cut into edges, as segment index + fraction. */
  cuts: number[];
}

function projSeg(q: Pt, a: Pt, b: Pt): { d: number; t: number } {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const l2 = vx * vx + vy * vy || 1e-12;
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / l2));
  return { d: Math.hypot(a[0] + vx * t - q[0], a[1] + vy * t - q[1]), t };
}

function cross(p: Pt, q: Pt, r: Pt, s: Pt): { t: number; u: number } | null {
  const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
  const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
  const e = 1e-7;
  return t < -e || t > 1 + e || u < -e || u > 1 + e ? null : { t: Math.min(1, Math.max(0, t)), u: Math.min(1, Math.max(0, u)) };
}

const at = (pts: Pt[], u: number): Pt => {
  const n = pts.length - 1;
  if (u >= n) return pts[n];
  const i = Math.floor(u);
  const t = u - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
};

export function fig(id: string, strokes: Stroke[], opts: { dots?: Dot[]; up?: boolean } = {}): Shape {
  const polys: Poly[] = strokes
    .flatMap(s => (typeof s === "string" ? parse(s) : [s]))
    .map(raw => {
      const pts = raw.filter((q, i) => i === 0 || dist(q, raw[i - 1]) > 1e-6).map(q => [q[0], q[1]] as Pt);
      const closed = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < 1e-6;
      return { pts, closed, cuts: closed ? [] : [0, pts.length - 1] };
    });

  // 1. Stroke ends (and the start of closed strokes) near another line are joined to it.
  for (let ai = 0; ai < polys.length; ai++) {
    const a = polys[ai];
    for (const end of a.closed ? [0] : [0, a.pts.length - 1]) {
      let best: { d: number; bi: number; u: number } | null = null;
      for (let bi = 0; bi < polys.length; bi++) {
        const b = polys[bi];
        for (let s = 0; s < b.pts.length - 1; s++) {
          if (bi === ai && (a.closed || Math.abs(s - end) <= 3 || Math.abs(s + 1 - end) <= 3)) continue;
          const h = projSeg(a.pts[end], b.pts[s], b.pts[s + 1]);
          // A closed stroke's start is usually just where the pen happened to begin (a circle's top): join it only when placed on a line on purpose.
          if (h.d < (a.closed ? SNAP_LOOP : SNAP) && (!best || h.d < best.d)) best = { d: h.d, bi, u: s + h.t };
        }
      }
      if (!best) continue;
      const q = at(polys[best.bi].pts, best.u);
      a.pts[end] = q;
      if (a.closed) {
        a.pts[a.pts.length - 1] = q;
        a.cuts.push(0);
      }
      polys[best.bi].cuts.push(best.u);
    }
  }

  // 2. Crossings and touches are cut on both strokes.
  const segs: { p: number; s: number; a: Pt; b: Pt }[] = [];
  polys.forEach((poly, p) => {
    for (let s = 0; s < poly.pts.length - 1; s++) segs.push({ p, s, a: poly.pts[s], b: poly.pts[s + 1] });
  });
  for (let i = 0; i < segs.length; i++) {
    const x = segs[i];
    for (let j = i + 1; j < segs.length; j++) {
      const y = segs[j];
      if (x.p === y.p) {
        const gap = Math.abs(x.s - y.s);
        if (gap <= 1 || (polys[x.p].closed && gap === polys[x.p].pts.length - 2)) continue;
      }
      if (Math.max(x.a[0], x.b[0]) < Math.min(y.a[0], y.b[0]) - 1e-6 || Math.max(y.a[0], y.b[0]) < Math.min(x.a[0], x.b[0]) - 1e-6) continue;
      if (Math.max(x.a[1], x.b[1]) < Math.min(y.a[1], y.b[1]) - 1e-6 || Math.max(y.a[1], y.b[1]) < Math.min(x.a[1], x.b[1]) - 1e-6) continue;
      const h = cross(x.a, x.b, y.a, y.b);
      if (!h) continue;
      polys[x.p].cuts.push(x.s + h.t);
      polys[y.p].cuts.push(y.s + h.u);
    }
  }

  // 3. Strokes split at their cuts into edges; cut points closer than MERGE share a vertex.
  const verts: Pt[] = [];
  const vid = (q: Pt) => {
    for (let i = 0; i < verts.length; i++) if (dist(verts[i], q) < MERGE) return i;
    verts.push(q);
    return verts.length - 1;
  };
  let raw: { a: number; b: number; pts: Pt[] }[] = [];
  for (const poly of polys) {
    const n = poly.pts.length - 1;
    let cuts = [...new Set(poly.cuts.map(u => Math.round(Math.min(n, Math.max(0, u)) * 1e6) / 1e6))];
    if (poly.closed) cuts = [...new Set(cuts.map(u => (u >= n ? 0 : u)))];
    cuts.sort((x, y) => x - y);
    if (poly.closed && !cuts.length) cuts = [0];
    const spans: [number, number][] = poly.closed
      ? cuts.map((c, i) => [c, i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + n])
      : cuts.slice(1).map((c, i) => [cuts[i], c]);
    const pt = (u: number) => at(poly.pts, poly.closed && u > n ? u - n : u);
    for (const [u0, u1] of spans) {
      const pts: Pt[] = [pt(u0)];
      for (let k = Math.floor(u0) + 1; k < u1; k++) pts.push(poly.pts[poly.closed ? k % n : k]);
      pts.push(pt(u1));
      const a = vid(pts[0]);
      const b = vid(pts[pts.length - 1]);
      pts[0] = verts[a];
      pts[pts.length - 1] = verts[b];
      const clean = pts.filter((q, i) => i === 0 || dist(q, pts[i - 1]) > 1e-6);
      if (a === b && pathLength(clean) < 3) continue;
      if (clean.length < 2) continue;
      raw.push({ a, b, pts: clean });
    }
  }

  // 4. Vertices that only join two lines are plain bends: merge their lines.
  for (let changed = true; changed; ) {
    changed = false;
    const inc: number[][] = verts.map(() => []);
    raw.forEach((e, i) => {
      inc[e.a].push(i);
      inc[e.b].push(i);
    });
    for (let v = 0; v < verts.length && !changed; v++) {
      if (inc[v].length !== 2 || inc[v][0] === inc[v][1]) continue;
      const [i, j] = inc[v];
      const e1 = raw[i];
      const e2 = raw[j];
      const p1 = e1.b === v ? e1.pts : [...e1.pts].reverse();
      const p2 = e2.a === v ? e2.pts : [...e2.pts].reverse();
      const merged = { a: e1.b === v ? e1.a : e1.b, b: e2.a === v ? e2.b : e2.a, pts: [...p1, ...p2.slice(1)] };
      raw = raw.filter((_, k) => k !== i && k !== j);
      raw.push(merged);
      changed = true;
    }
  }

  // 5. Fit into the 100x100 box.
  const used = [...new Set(raw.flatMap(e => [e.a, e.b]))];
  const index = new Map(used.map((v, i) => [v, i]));
  const all = raw.flatMap(e => e.pts);
  const xs = all.map(q => q[0]);
  const ys = all.map(q => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = 78 / Math.max(x1 - x0, y1 - y0, 1e-6);
  const f = (q: Pt): Pt => [50 + (q[0] - (x0 + x1) / 2) * k, 50 + (q[1] - (y0 + y1) / 2) * k];
  return {
    id,
    verts: used.map(v => f(verts[v])),
    edges: raw.map(e => makeEdge(index.get(e.a)!, index.get(e.b)!, e.pts.map(f))),
    dots: (opts.dots ?? []).map(d => {
      const [x, y] = f([d.x, d.y]);
      return { x, y, r: d.r * k };
    }),
    up: opts.up ?? true,
  };
}
