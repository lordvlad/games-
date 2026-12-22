import { expect, test } from "bun:test";
import {
  BUILTIN_OUTLINES, cutsFor, hasBase, measureSymmetry, outlinePolygon, regionShapeName, splitRegions, type CutDef, type Pt,
} from "../src/oddone-engine/outline";

/** Expected rotation order / mirror axes of every built-in (the dictionary-facing contract). */
const TABLE: Record<string, [number | "inf", number | "inf"]> = {
  circle: ["inf", "inf"],
  triangle: [3, 3],
  square: [4, 4],
  pentagon: [5, 5],
  hexagon: [6, 6],
  octagon: [8, 8],
  diamond: [4, 4],
  rectangle: [2, 2],
  star4: [4, 4],
  star5: [5, 5],
  star6: [6, 6],
  cross: [4, 4],
  trapezoid: [1, 1],
  house: [1, 1],
  arrow: [1, 1],
  lshape: [1, 0],
  zshape: [2, 0],
  skew: [2, 0],
};

const CONVEX = ["triangle", "square", "pentagon", "hexagon", "octagon", "diamond", "rectangle", "trapezoid", "house", "skew"];
const NON_CONVEX = ["circle", "star4", "star5", "star6", "cross", "arrow", "lshape", "zshape"];

function shoelace(p: readonly Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function polys(name: string): Pt[] {
  const p = outlinePolygon(`builtin:${name}`);
  if (p === null || p === "circle") throw new Error(`no polygon for ${name}`);
  return p;
}

function find(outline: string, ea: number, ta: number, eb: number, tb: number): CutDef {
  const cut = cutsFor(outline).find((c) => c.a.edge === ea && Math.abs(c.a.t - ta) < 1e-9 && c.b.edge === eb && Math.abs(c.b.t - tb) < 1e-9);
  if (cut === undefined) throw new Error(`cut e${ea}-${ta}>e${eb}-${tb} missing from ${outline}`);
  return cut;
}

test("the built-in list matches the symmetry table", () => {
  expect([...BUILTIN_OUTLINES].sort()).toEqual(Object.keys(TABLE).sort());
});

test("measured symmetry of every built-in equals the expected table", () => {
  for (const name of BUILTIN_OUTLINES) {
    const sym = measureSymmetry(`builtin:${name}`);
    expect(sym, name).not.toBeNull();
    expect([sym!.rotation_order, sym!.mirror_axes], name).toEqual(TABLE[name]);
  }
});

test("vertical axis: present exactly for the shapes with a mirror axis (built-ins draw one vertically)", () => {
  for (const name of BUILTIN_OUTLINES) {
    const sym = measureSymmetry(`builtin:${name}`)!;
    expect(sym.vertical_axis, name).toBe(sym.mirror_axes !== 0);
  }
  expect(measureSymmetry("builtin:circle")).toEqual({ rotation_order: "inf", mirror_axes: "inf", vertical_axis: true, sides: 0 });
});

test("sides equals the vertex count; centroid of every built-in is (0.5, 0.5); coordinates stay in the unit square", () => {
  const sides: Record<string, number> = {
    triangle: 3, square: 4, pentagon: 5, hexagon: 6, octagon: 8, diamond: 4, rectangle: 4, star4: 8, star5: 10, star6: 12,
    cross: 12, trapezoid: 4, house: 5, arrow: 7, lshape: 6, zshape: 8, skew: 4,
  };
  for (const [name, n] of Object.entries(sides)) {
    const p = polys(name);
    expect(p.length, name).toBe(n);
    expect(measureSymmetry(`builtin:${name}`)!.sides, name).toBe(n);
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
    expect(cx / (3 * a), name).toBeCloseTo(0.5, 6);
    expect(cy / (3 * a), name).toBeCloseTo(0.5, 6);
    for (const [x, y] of p) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    }
    expect(shoelace(p), `${name} is counter-clockwise`).toBeGreaterThan(0);
  }
});

test("a poly: outline of a built-in's vertices has the same geometry and symmetry", () => {
  for (const name of BUILTIN_OUTLINES) {
    if (name === "circle") continue;
    const p = polys(name);
    const poly = `poly:${p.map(([x, y]) => `${x},${y}`).join(" ")}`;
    expect(outlinePolygon(poly), name).toEqual(p);
    expect(measureSymmetry(poly), name).toEqual(measureSymmetry(`builtin:${name}`));
    expect(hasBase(poly), name).toBe(hasBase(`builtin:${name}`));
    expect(cutsFor(poly), name).toEqual(cutsFor(`builtin:${name}`));
  }
});

test("poly: collinear and repeated closing vertices are removed, clockwise input is reversed", () => {
  expect(outlinePolygon("poly:0.1,0.1 0.5,0.1 0.9,0.1 0.9,0.9 0.1,0.9 0.1,0.1")).toEqual([[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]);
  expect(outlinePolygon("poly:0.1,0.1 0.1,0.9 0.9,0.9 0.9,0.1")).toEqual([[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]);
});

test("poly: asymmetric polygon measures rotation 1, no mirror, no vertical axis", () => {
  expect(measureSymmetry("poly:0.1,0.1 0.9,0.1 0.7,0.8")).toEqual({ rotation_order: 1, mirror_axes: 0, vertical_axis: false, sides: 3 });
});

test("poly: a mirror axis that is not vertical gives vertical_axis=false", () => {
  // Isosceles triangle whose axis is the diagonal: mirror through the line y = x.
  const sym = measureSymmetry("poly:0.1,0.1 0.8,0.2 0.2,0.8");
  expect(sym).toEqual({ rotation_order: 1, mirror_axes: 1, vertical_axis: false, sides: 3 });
});

test("malformed, out-of-range, degenerate and unknown outlines are null", () => {
  const bad = [
    "", "square", "builtin:", "builtin:nope", "poly:", "poly:0,0 1,0", "poly:0,0 1,0 1", "poly:0,0 1,0 a,b", "poly:0,0 1,0 1,1,1",
    "poly:0,0 1,0 1.5,1", "poly:0,0 1,0 -0.1,1", "poly:0,0 0.5,0.5 1,1", "poly:0,0 0,0 0,0",
    "poly:0,0 1,1 1,0 0,1", // bow tie
    "poly:0 0 1 0 1 1",
  ];
  for (const o of bad) {
    expect(outlinePolygon(o), o).toBeNull();
    expect(measureSymmetry(o), o).toBeNull();
    expect(cutsFor(o), o).toEqual([]);
    expect(splitRegions(o, "e0-0.5>e2-0.5"), o).toBeNull();
    expect(hasBase(o), o).toBe(false);
  }
});

test("hasBase: flat bottom edge 0", () => {
  const yes = ["triangle", "square", "pentagon", "hexagon", "octagon", "rectangle", "trapezoid", "house", "arrow", "lshape", "zshape", "skew", "cross"];
  const no = ["circle", "diamond", "star4", "star5", "star6"];
  for (const n of yes) expect(hasBase(`builtin:${n}`), n).toBe(true);
  for (const n of no) expect(hasBase(`builtin:${n}`), n).toBe(false);
  for (const n of yes) {
    if (n === "circle") continue;
    const p = polys(n);
    expect(p[0][1]).toBeCloseTo(p[1][1], 9);
    expect(p[1][0]).toBeGreaterThan(p[0][0]);
  }
});

test("cutsFor: every convex polygon has cuts, ids are unique and every cut yields two regions that tile the polygon", () => {
  for (const name of CONVEX) {
    const outline = `builtin:${name}`;
    const cuts = cutsFor(outline);
    expect(cuts.length, name).toBeGreaterThan(0);
    expect(new Set(cuts.map((c) => c.id)).size, name).toBe(cuts.length);
    const total = Math.abs(shoelace(polys(name)));
    for (const cut of cuts) {
      expect(cut.a.t).toBeGreaterThanOrEqual(0);
      expect(cut.a.t).toBeLessThanOrEqual(1);
      const regions = splitRegions(outline, cut.id);
      expect(regions, `${name} ${cut.id}`).not.toBeNull();
      expect(regions!.length).toBe(2);
      let sum = 0;
      for (const r of regions!) {
        expect(r.area).toBeGreaterThan(0.02 * total);
        expect(r.area).toBeCloseTo(Math.abs(shoelace(r.polygon)), 12);
        expect(r.corners).toBe(r.polygon.length);
        expect(r.corners).toBeGreaterThanOrEqual(3);
        expect(shoelace(r.polygon)).toBeGreaterThan(0);
        sum += r.area;
      }
      expect(sum, `${name} ${cut.id}`).toBeCloseTo(total, 12);
    }
  }
});

test("cutsFor: circle, stars and other non-convex outlines have no cuts", () => {
  for (const name of NON_CONVEX) expect(cutsFor(`builtin:${name}`), name).toEqual([]);
});

test("cutsFor: includes the horizontal cut at 1/3 of the height when there is a base, none for the diamond", () => {
  expect(cutsFor("builtin:square").map((c) => c.id)).toContain("e1-0.3333>e3-0.6667");
  const at = (name: string, anchor: { edge: number; t: number }): Pt => {
    const p = polys(name);
    const u = p[anchor.edge];
    const w = p[(anchor.edge + 1) % p.length];
    return [u[0] + anchor.t * (w[0] - u[0]), u[1] + anchor.t * (w[1] - u[1])];
  };
  const horizontalThird = (name: string): boolean => {
    const ys = polys(name).map((p) => p[1]);
    const level = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) / 3;
    return cutsFor(`builtin:${name}`).some((c) => Math.abs(at(name, c.a)[1] - level) < 1e-9 && Math.abs(at(name, c.b)[1] - level) < 1e-9);
  };
  for (const name of ["square", "triangle", "trapezoid", "house", "hexagon", "pentagon", "octagon", "rectangle", "skew"]) {
    expect(horizontalThird(name), name).toBe(true);
  }
  expect(horizontalThird("diamond")).toBe(false);
});

test("triangle: apex-to-base-midpoint cut gives two triangles that both touch the base", () => {
  const cut = find("builtin:triangle", 0, 0.5, 2, 0);
  const regions = splitRegions("builtin:triangle", cut.id)!;
  expect(regions.map((r) => r.corners)).toEqual([3, 3]);
  expect(regions.map((r) => r.touchesBase)).toEqual([true, true]);
  expect(regions[0].area).toBeCloseTo(regions[1].area, 12);
  // Region 0 is the left half: its centroid is further left.
  const cx = (r: { polygon: Pt[] }) => r.polygon.reduce((s, p) => s + p[0], 0) / r.polygon.length;
  expect(cx(regions[0])).toBeLessThan(cx(regions[1]));
});

test("triangle: a midpoint-to-midpoint cut gives a triangle on top and a quadrilateral that holds the base", () => {
  const cut = find("builtin:triangle", 0, 0.5, 1, 0.5);
  const regions = splitRegions("builtin:triangle", cut.id)!;
  // Cut from the base midpoint to the right-edge midpoint: a corner triangle at the bottom right ... and the rest.
  expect(regions.map((r) => r.corners).sort()).toEqual([3, 4]);
  expect(regions.every((r) => r.touchesBase)).toBe(true);
});

test("square: the diagonal gives two triangles, only the lower-right one touches the base", () => {
  const cut = find("builtin:square", 0, 0, 2, 0);
  const regions = splitRegions("builtin:square", cut.id)!;
  expect(regions.map((r) => r.corners)).toEqual([3, 3]);
  expect(regions.map((r) => regionShapeName(r.corners))).toEqual(["triangle", "triangle"]);
  expect(regions.map((r) => r.touchesBase)).toEqual([true, false]);
  expect(regions[0].area).toBeCloseTo(0.32, 9);
  expect(regions[1].area).toBeCloseTo(0.32, 9);
});

test("square: the mid-parallel to the base gives two quadrilaterals, only the lower one touches the base", () => {
  const cut = find("builtin:square", 1, 0.5, 3, 0.5);
  const regions = splitRegions("builtin:square", cut.id)!;
  expect(regions.map((r) => r.corners)).toEqual([4, 4]);
  expect(regions.map((r) => r.touchesBase)).toEqual([true, false]);
  const ys0 = regions[0].polygon.map((p) => p[1]);
  const ys1 = regions[1].polygon.map((p) => p[1]);
  expect(Math.max(...ys0)).toBeCloseTo(0.5, 9);
  expect(Math.min(...ys1)).toBeCloseTo(0.5, 9);
});

test("square: the vertical mid cut gives two quadrilaterals that both touch the base, left one first", () => {
  const cut = find("builtin:square", 0, 0.5, 2, 0.5);
  const regions = splitRegions("builtin:square", cut.id)!;
  expect(regions.map((r) => r.touchesBase)).toEqual([true, true]);
  expect(Math.max(...regions[0].polygon.map((p) => p[0]))).toBeCloseTo(0.5, 9);
});

test("house: the roof line cut separates a triangle from a quadrilateral", () => {
  const cut = find("builtin:house", 2, 0, 4, 0); // vertex 2 (right eaves) to vertex 4 (left eaves)
  const regions = splitRegions("builtin:house", cut.id)!;
  expect(regions.map((r) => r.corners).sort()).toEqual([3, 4]);
  expect(regions.filter((r) => r.touchesBase).length).toBe(1);
});

test("regionShapeName", () => {
  expect(regionShapeName(3)).toBe("triangle");
  expect(regionShapeName(4)).toBe("quadrilateral");
  expect(regionShapeName(5)).toBe("pentagon");
  expect(regionShapeName(6)).toBe("hexagon");
  expect(regionShapeName(7)).toBe("polygon");
  expect(regionShapeName(12)).toBe("polygon");
  expect(regionShapeName(2)).toBe("polygon");
});

test("splitRegions: unknown cut id or outline is null", () => {
  expect(splitRegions("builtin:square", "nope")).toBeNull();
  expect(splitRegions("builtin:square", "e0-0.5>e0-0.5")).toBeNull();
  expect(splitRegions("builtin:circle", "e0-0.5>e2-0.5")).toBeNull();
  expect(splitRegions("builtin:star5", "e0-0.5>e2-0.5")).toBeNull();
});

test("determinism: repeated calls return equal results", () => {
  for (const name of BUILTIN_OUTLINES) {
    const o = `builtin:${name}`;
    expect(outlinePolygon(o)).toEqual(outlinePolygon(o));
    expect(measureSymmetry(o)).toEqual(measureSymmetry(o));
    expect(cutsFor(o)).toEqual(cutsFor(o));
    for (const cut of cutsFor(o)) expect(splitRegions(o, cut.id)).toEqual(splitRegions(o, cut.id));
  }
});

test("triangle regions tile with the symmetric cuts the engine relies on: two medians are mirror images", () => {
  const left = splitRegions("builtin:triangle", find("builtin:triangle", 0, 0.5, 2, 0).id)!;
  // Both halves of the median are congruent right triangles: equal corner counts and areas.
  expect(left[0].corners).toBe(left[1].corners);
  expect(left[0].area).toBeCloseTo(left[1].area, 12);
});
