/**
 * Shape outlines for the odd-one-out engine: geometry, measured symmetry and straight cuts.
 *
 * An outline is `builtin:<name>` or `poly:x,y x,y ...` (unit-square coordinates, y grows UP, counter-clockwise, vertex 0
 * at the bottom-left). Symmetry is never looked up: it is MEASURED from the vertex geometry, so a dictionary that claims
 * a wrong rotation order or mirror count for a shape can be caught by comparing against `measureSymmetry`.
 *
 * Conventions of the built-ins: a mirror axis, if any, is the vertical axis through the centre; a polygon with a flat
 * bottom starts at the left end of that bottom edge, so edge 0 (vertex 0 -> vertex 1) is the "base".
 *
 * Pure and deterministic: no DOM, no randomness, no clock.
 */

export type Pt = readonly [number, number];

/** Names (without the `builtin:` prefix) of every built-in outline. */
export const BUILTIN_OUTLINES: readonly string[] = [
  "circle", "triangle", "square", "pentagon", "hexagon", "octagon", "diamond", "rectangle", "star4", "star5", "star6",
  "cross", "trapezoid", "house", "arrow", "lshape", "zshape", "skew",
];

/** Tolerance for cleaning polygons and for comparing points while cutting. */
const EPS = 1e-9;
/** Tolerance (unit-square coordinates) when matching vertices under a symmetry transform. */
const SYM_TOL = 1e-6;
/** A cut must leave both regions with more than this share of the whole area. */
const MIN_REGION_SHARE = 0.02;

// ---- polygon basics -----------------------------------------------------------------------------------------------------

function signedArea(p: readonly Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

/** Centroid of the polygon AREA (not of its vertices). */
function centroid(p: readonly Pt[]): Pt {
  let cx = 0;
  let cy = 0;
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const u = p[i];
    const w = p[(i + 1) % p.length];
    const k = u[0] * w[1] - w[0] * u[1];
    a += k;
    cx += (u[0] + w[0]) * k;
    cy += (u[1] + w[1]) * k;
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/** Drops repeated vertices and vertices that lie on the line through their neighbours (cyclically, until stable). */
function cleanPolygon(pts: readonly Pt[]): Pt[] {
  const out = pts.slice();
  let removed = true;
  while (removed && out.length >= 3) {
    removed = false;
    for (let i = 0; i < out.length && out.length >= 3; i++) {
      const a = out[(i + out.length - 1) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const dup = Math.hypot(b[0] - a[0], b[1] - a[1]) < EPS;
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (dup && i === 0) {
        out.pop();
        i--;
        removed = true;
      } else if (dup || Math.abs(cross) < EPS) {
        out.splice(i, 1);
        i--;
        removed = true;
      }
    }
  }
  return out;
}

/** True when every turn of the (clean, counter-clockwise) polygon is strictly left. */
function isConvex(p: readonly Pt[]): boolean {
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const c = p[(i + 2) % p.length];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= EPS) return false;
  }
  return true;
}

function orient(a: Pt, b: Pt, c: Pt): number {
  const v = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return Math.abs(v) < EPS ? 0 : v > 0 ? 1 : -1;
}

function onSegment(a: Pt, b: Pt, p: Pt): boolean {
  return p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS && p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS;
}

/** Closed segments ab and cd share at least one point. */
function segmentsTouch(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && onSegment(a, b, c)) || (o2 === 0 && onSegment(a, b, d)) || (o3 === 0 && onSegment(c, d, a)) || (o4 === 0 && onSegment(c, d, b));
}

/** True when two non-adjacent edges touch. */
function selfIntersects(p: readonly Pt[]): boolean {
  const n = p.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsTouch(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return true;
    }
  }
  return false;
}

// ---- built-in outlines --------------------------------------------------------------------------------------------------

/** Rounds away float noise so equal coordinates are bit-identical and round-trip through `poly:` strings. */
const snap = (v: number): number => Math.round(v * 1e9) / 1e9 + 0;

/** Regular polygon around (0.5, 0.5); `startDeg` is the angle of the first generated vertex. */
function regular(n: number, radius: number, startDeg: number): Pt[] {
  return Array.from({ length: n }, (_, k): Pt => {
    const a = ((startDeg + (360 * k) / n) * Math.PI) / 180;
    return [0.5 + radius * Math.cos(a), 0.5 + radius * Math.sin(a)];
  });
}

/** Star with `points` tips (apex up): alternating outer / inner vertices, counter-clockwise. */
function star(points: number, outer: number, innerRatio: number): Pt[] {
  return Array.from({ length: points * 2 }, (_, k): Pt => {
    const a = ((90 + (180 * k) / points) * Math.PI) / 180;
    const r = k % 2 === 0 ? outer : outer * innerRatio;
    return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)];
  });
}

/** Tetromino outline from lattice corners, scaled by `s`. */
function lattice(corners: readonly (readonly [number, number])[], s: number): Pt[] {
  return corners.map(([x, y]): Pt => [x * s, y * s]);
}

function rawBuiltin(name: string): Pt[] | null {
  switch (name) {
    case "triangle": return regular(3, 0.48, 90);
    case "square": return [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]];
    case "pentagon": return regular(5, 0.48, 90);
    case "hexagon": return regular(6, 0.48, 0);
    case "octagon": return regular(8, 0.52, 22.5);
    case "diamond": return regular(4, 0.48, 90);
    case "rectangle": return [[0.05, 0.275], [0.95, 0.275], [0.95, 0.725], [0.05, 0.725]];
    case "star4": return star(4, 0.48, 0.4);
    case "star5": return star(5, 0.48, 0.4);
    case "star6": return star(6, 0.48, 0.55);
    case "cross":
      return [[0.35, 0.05], [0.65, 0.05], [0.65, 0.35], [0.95, 0.35], [0.95, 0.65], [0.65, 0.65], [0.65, 0.95], [0.35, 0.95], [0.35, 0.65], [0.05, 0.65], [0.05, 0.35], [0.35, 0.35]];
    case "trapezoid": return [[0.05, 0.25], [0.95, 0.25], [0.75, 0.75], [0.25, 0.75]];
    case "house": return [[0.2, 0.1], [0.8, 0.1], [0.8, 0.7], [0.5, 0.95], [0.2, 0.7]];
    case "arrow":
      return [[0.35, 0.05], [0.65, 0.05], [0.65, 0.55], [0.9, 0.55], [0.5, 0.95], [0.1, 0.55], [0.35, 0.55]];
    case "lshape": return lattice([[0, 0], [2, 0], [2, 1], [1, 1], [1, 3], [0, 3]], 0.27);
    case "zshape": return lattice([[1, 0], [3, 0], [3, 1], [2, 1], [2, 2], [0, 2], [0, 1], [1, 1]], 0.28);
    case "skew": return [[0.1, 0.3], [0.7, 0.3], [0.9, 0.7], [0.3, 0.7]];
    default: return null;
  }
}

/** Centres the polygon's area centroid on (0.5, 0.5), snaps float noise and starts at the lowest-then-leftmost vertex. */
function finishBuiltin(raw: readonly Pt[]): Pt[] {
  const [cx, cy] = centroid(raw);
  const pts = raw.map((p): Pt => [snap(p[0] + 0.5 - cx), snap(p[1] + 0.5 - cy)]);
  let start = 0;
  for (let i = 1; i < pts.length; i++) {
    const better = pts[i][1] < pts[start][1] - EPS || (Math.abs(pts[i][1] - pts[start][1]) <= EPS && pts[i][0] < pts[start][0]);
    if (better) start = i;
  }
  return [...pts.slice(start), ...pts.slice(0, start)];
}

// ---- parsing ------------------------------------------------------------------------------------------------------------

const NUM = "[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?";
const POINT_RE = new RegExp(`^(${NUM}),(${NUM})$`);

/**
 * Parses the body of a `poly:` outline. Returns null for fewer than 3 points, malformed or out-of-range numbers,
 * degenerate (zero-area) or self-touching polygons. Clockwise input is reversed (vertex 0 stays first).
 */
function parsePoly(body: string): Pt[] | null {
  const tokens = body.trim().split(/\s+/);
  if (tokens.length < 3) return null;
  const pts: Pt[] = [];
  for (const tok of tokens) {
    const m = POINT_RE.exec(tok);
    if (m === null) return null;
    const x = Number(m[1]);
    const y = Number(m[2]);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
    pts.push([x, y]);
  }
  const clean = cleanPolygon(pts);
  if (clean.length < 3) return null;
  const area = signedArea(clean);
  if (Math.abs(area) < EPS) return null;
  const ccw: Pt[] = area > 0 ? clean : [clean[0], ...clean.slice(1).reverse()];
  return selfIntersects(ccw) ? null : ccw;
}

/**
 * Vertices of an outline: "circle" for `builtin:circle`, a counter-clockwise vertex list (no repeated closing vertex, no
 * collinear vertices) otherwise, null for an unknown or malformed outline.
 */
export function outlinePolygon(outline: string): Pt[] | "circle" | null {
  if (typeof outline !== "string") return null;
  if (outline.startsWith("builtin:")) {
    const name = outline.slice(8);
    if (name === "circle") return "circle";
    const raw = rawBuiltin(name);
    return raw === null ? null : finishBuiltin(raw);
  }
  if (outline.startsWith("poly:")) return parsePoly(outline.slice(5));
  return null;
}

// ---- symmetry -----------------------------------------------------------------------------------------------------------

export interface Symmetry {
  rotation_order: number | "inf";
  mirror_axes: number | "inf";
  vertical_axis: boolean;
  /** Polygon edge count; 0 for the circle. */
  sides: number;
}

/**
 * True when `map` sends the polygon onto itself: every vertex lands on a vertex and neighbours stay neighbours
 * (in the same direction for a rotation, reversed for a reflection).
 */
function mapsOntoItself(pts: readonly Pt[], map: (p: Pt) => Pt, reflection: boolean): boolean {
  const n = pts.length;
  const target = pts.map((p) => {
    const q = map(p);
    return pts.findIndex((v) => Math.abs(v[0] - q[0]) <= SYM_TOL && Math.abs(v[1] - q[1]) <= SYM_TOL);
  });
  const step = reflection ? n - 1 : 1;
  return target.every((t, i) => t >= 0 && target[(i + 1) % n] === (t + step) % n);
}

/** Measures rotation order, mirror axes and the vertical axis from the vertex geometry (centre = area centroid). */
export function measureSymmetry(outline: string): Symmetry | null {
  const poly = outlinePolygon(outline);
  if (poly === null) return null;
  if (poly === "circle") return { rotation_order: "inf", mirror_axes: "inf", vertical_axis: true, sides: 0 };

  const n = poly.length;
  const [cx, cy] = centroid(poly);

  // Rotations by 360/k map the polygon onto itself exactly when k divides the true order, so the largest such k is it.
  let rotation = 1;
  for (let k = n; k >= 2; k--) {
    const ang = (2 * Math.PI) / k;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const rotate = (p: Pt): Pt => [cx + cos * (p[0] - cx) - sin * (p[1] - cy), cy + sin * (p[0] - cx) + cos * (p[1] - cy)];
    if (mapsOntoItself(poly, rotate, false)) {
      rotation = k;
      break;
    }
  }

  const reflectAbout = (phi: number) => {
    const c2 = Math.cos(2 * phi);
    const s2 = Math.sin(2 * phi);
    return (p: Pt): Pt => [cx + c2 * (p[0] - cx) + s2 * (p[1] - cy), cy + s2 * (p[0] - cx) - c2 * (p[1] - cy)];
  };

  // A mirror axis through the centre sends a reference vertex to a vertex at the same radius: try each such partner.
  const radius = poly.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
  const ref = radius.findIndex((r) => r > SYM_TOL);
  const axes: number[] = [];
  if (ref >= 0) {
    const thetaRef = Math.atan2(poly[ref][1] - cy, poly[ref][0] - cx);
    for (let j = 0; j < n; j++) {
      if (Math.abs(radius[j] - radius[ref]) > SYM_TOL) continue;
      const theta = Math.atan2(poly[j][1] - cy, poly[j][0] - cx);
      const phi = ((((thetaRef + theta) / 2) % Math.PI) + Math.PI) % Math.PI;
      const seen = axes.some((q) => Math.min(Math.abs(phi - q), Math.PI - Math.abs(phi - q)) < SYM_TOL);
      if (!seen && mapsOntoItself(poly, reflectAbout(phi), true)) axes.push(phi);
    }
  }

  return {
    rotation_order: rotation,
    mirror_axes: axes.length,
    vertical_axis: mapsOntoItself(poly, reflectAbout(Math.PI / 2), true),
    sides: n,
  };
}

// ---- cuts ---------------------------------------------------------------------------------------------------------------

export interface CutDef {
  /** Stable id such as "e0-0.5>e2-0.5": edge index and parameter of each end, lower edge first. */
  id: string;
  a: { edge: number; t: number };
  b: { edge: number; t: number };
}

export interface Region {
  polygon: Pt[];
  /** Vertex count of the region polygon with collinear points removed. */
  corners: number;
  /** Shares a segment of positive length with polygon edge 0 (the bottom edge). */
  touchesBase: boolean;
  area: number;
}

type Anchor = { edge: number; t: number };

function pointAt(poly: readonly Pt[], a: Anchor): Pt {
  const p = poly[a.edge];
  const q = poly[(a.edge + 1) % poly.length];
  return [p[0] + a.t * (q[0] - p[0]), p[1] + a.t * (q[1] - p[1])];
}

/** Cuts the polygon along the chord from `a` to `b` (a.edge < b.edge): two counter-clockwise polygons, cleaned. */
function splitPolygon(poly: readonly Pt[], a: Anchor, b: Anchor): [Pt[], Pt[]] {
  const n = poly.length;
  const pa = pointAt(poly, a);
  const pb = pointAt(poly, b);
  const first: Pt[] = [pa];
  for (let i = a.edge + 1; i <= b.edge; i++) first.push(poly[i]);
  first.push(pb);
  const second: Pt[] = [pb];
  for (let i = (b.edge + 1) % n; ; i = (i + 1) % n) {
    second.push(poly[i]);
    if (i === a.edge) break;
  }
  second.push(pa);
  return [cleanPolygon(first), cleanPolygon(second)];
}

function overlapsBase(poly: readonly Pt[], region: readonly Pt[]): boolean {
  const [x0, y0] = poly[0];
  const [x1, y1] = poly[1];
  const len = Math.hypot(x1 - x0, y1 - y0);
  const dx = (x1 - x0) / len;
  const dy = (y1 - y0) / len;
  const along = (p: Pt): number => (p[0] - x0) * dx + (p[1] - y0) * dy;
  const off = (p: Pt): number => Math.abs((p[0] - x0) * dy - (p[1] - y0) * dx);
  for (let i = 0; i < region.length; i++) {
    const u = region[i];
    const w = region[(i + 1) % region.length];
    if (off(u) > EPS || off(w) > EPS) continue;
    const lo = Math.max(Math.min(along(u), along(w)), 0);
    const hi = Math.min(Math.max(along(u), along(w)), len);
    if (hi - lo > EPS) return true;
  }
  return false;
}

/** Region 0 is the one whose area centroid is lower (ties: further left); region 1 is the other. */
function buildRegions(poly: readonly Pt[], a: Anchor, b: Anchor): Region[] {
  const regions = splitPolygon(poly, a, b).map((polygon): Region => ({
    polygon,
    corners: polygon.length,
    touchesBase: polygon.length >= 3 && overlapsBase(poly, polygon),
    area: Math.abs(signedArea(polygon)),
  }));
  const [r0, r1] = regions;
  const c0 = r0.polygon.length >= 3 ? centroid(r0.polygon) : ([0, 0] as Pt);
  const c1 = r1.polygon.length >= 3 ? centroid(r1.polygon) : ([0, 0] as Pt);
  const firstIsLower = Math.abs(c0[1] - c1[1]) > EPS ? c0[1] < c1[1] : c0[0] <= c1[0];
  return firstIsLower ? [r0, r1] : [r1, r0];
}

const fmtT = (t: number): string => String(Math.round(t * 1e4) / 1e4);

/**
 * Deterministic cuts of a CONVEX polygonal outline: midpoint-to-midpoint, vertex-to-midpoint, vertex-to-vertex diagonals
 * and a cut parallel to the base at 1/3 of the height (when edge 0 is a flat bottom). Every cut leaves two regions of
 * more than 2% of the area each. Circle, stars and other non-convex outlines have no cuts.
 */
export function cutsFor(outline: string): CutDef[] {
  const poly = outlinePolygon(outline);
  if (poly === null || poly === "circle" || !isConvex(poly)) return [];
  const n = poly.length;
  const total = Math.abs(signedArea(poly));
  const cuts = new Map<string, CutDef>();

  const add = (p: Anchor, q: Anchor): void => {
    const [a, b] = p.edge < q.edge || (p.edge === q.edge && p.t <= q.t) ? [p, q] : [q, p];
    const id = `e${a.edge}-${fmtT(a.t)}>e${b.edge}-${fmtT(b.t)}`;
    if (cuts.has(id) || a.edge === b.edge) return;
    const regions = buildRegions(poly, a, b);
    if (regions.some((r) => r.corners < 3 || r.area <= MIN_REGION_SHARE * total)) return;
    cuts.set(id, { id, a: { edge: a.edge, t: a.t }, b: { edge: b.edge, t: b.t } });
  };

  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) add({ edge: i, t: 0.5 }, { edge: j, t: 0.5 });
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      if (j !== k && j !== (k + n - 1) % n) add({ edge: k, t: 0 }, { edge: j, t: 0.5 });
    }
  }
  for (let k = 0; k < n; k++) {
    for (let m = k + 2; m < n; m++) {
      if (!(k === 0 && m === n - 1)) add({ edge: k, t: 0 }, { edge: m, t: 0 });
    }
  }

  if (hasBase(outline)) {
    const ys = poly.map((p) => p[1]);
    const yMin = Math.min(...ys);
    const level = yMin + (Math.max(...ys) - yMin) / 3;
    const hits: Anchor[] = [];
    for (let i = 0; i < n; i++) {
      const y0 = poly[i][1];
      const y1 = poly[(i + 1) % n][1];
      if (Math.abs(y0 - level) <= EPS) hits.push({ edge: i, t: 0 });
      else if ((y0 - level) * (y1 - level) < 0) hits.push({ edge: i, t: (level - y0) / (y1 - y0) });
    }
    if (hits.length === 2) add(hits[0], hits[1]);
  }
  return [...cuts.values()];
}

/**
 * The two regions of a cut listed by `cutsFor`, ordered deterministically: region 0 has the lower area centroid (ties:
 * the left one). Null for an unknown outline or cut id.
 */
export function splitRegions(outline: string, cutId: string): Region[] | null {
  const poly = outlinePolygon(outline);
  if (poly === null || poly === "circle") return null;
  const cut = cutsFor(outline).find((c) => c.id === cutId);
  return cut === undefined ? null : buildRegions(poly, cut.a, cut.b);
}

export function regionShapeName(corners: number): "triangle" | "quadrilateral" | "pentagon" | "hexagon" | "polygon" {
  switch (corners) {
    case 3: return "triangle";
    case 4: return "quadrilateral";
    case 5: return "pentagon";
    case 6: return "hexagon";
    default: return "polygon";
  }
}

/** True for a polygon whose edge 0 is horizontal and at the minimal y (a flat bottom the shape stands on). */
export function hasBase(outline: string): boolean {
  const poly = outlinePolygon(outline);
  if (poly === null || poly === "circle") return false;
  const yMin = Math.min(...poly.map((p) => p[1]));
  return Math.abs(poly[0][1] - poly[1][1]) <= EPS && Math.abs(poly[0][1] - yMin) <= EPS;
}
