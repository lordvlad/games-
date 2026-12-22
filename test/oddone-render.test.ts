import { describe, expect, test } from "bun:test";
import { compile, generate, isEngineError, type Compiled, type Mode, type Scene } from "../src/oddone-engine";
import { elementExtent } from "../src/oddone-engine/scene";
import { cutsFor } from "../src/oddone-engine/outline";
import { boardLayout } from "../src/games/oddone/board";
import { FRAME, INNER, latticeCells, layoutScene, MIN_SHRINK, PAD, sizeFactor, type DrawItem, type SceneLayout } from "../src/games/oddone/scene-layout";
import { referenceDictionary } from "./fixtures/oddone-reference-dict";

const dict = referenceDictionary();
const compiled = compile(dict, { skipProbe: true, scope: { tiers: ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8"], options: [4], modes: ["P", "C", "S", "PC", "PS", "CS", "PCS"] } });
if (!compiled.ok) throw new Error(compiled.message);
const c: Compiled = compiled;

/** Real scenes of the engine: tiers T1..T8, every mode, several seeds. */
const MODES: Mode[] = ["P", "S", "PC", "PS", "PCS", "C", "CS"];
const realScenes: Scene[] = [];
for (let t = 1; t <= 8; t++) {
  for (const mode of MODES) {
    for (let seed = 1; seed <= 3; seed++) {
      const p = generate(c, { tier: `T${t}`, seed: seed * 7 + t, options: 4, mode, accept_limited: true });
      if (!isEngineError(p)) realScenes.push(...p.options);
    }
  }
}

/** Hand-made scenes so that every arrangement, size, fill, turn and mirror is covered whatever the generator drew. */
const P = ["dog", "cat", "rabbit", "pine_tree", "sunflower", "tulip", "mouse", "daisy", "orchid"];
const SHAPES = ["circle", "triangle", "square", "pentagon", "hexagon", "star5", "rectangle", "arrow", "lshape", "skew", "zshape", "trapezoid", "diamond"];
const COLOURS = ["red", "orange", "yellow", "pink", "brown", "green", "teal", "blue", "purple", "grey", "black", "white"];
const SIZES = ["small", "medium", "large"] as const;
const FILLS = ["solid", "outline", "striped"] as const;

function elements(k: number, salt: number) {
  return Array.from({ length: k }, (_, i) => {
    const n = i + salt;
    const kind = n % 3;
    const glyph = kind === 0 ? (P[n % P.length] as string) : kind === 1 ? (SHAPES[n % SHAPES.length] as string) : "swatch";
    return {
      glyph,
      colour: n % 4 === 3 ? undefined : (COLOURS[(n * 5) % COLOURS.length] as string),
      fill: kind === 0 ? undefined : FILLS[n % 3],
      size: SIZES[(n >> 1) % 3],
      turn: (n % 8) * 45,
      mirror: n % 5 === 0,
    };
  });
}

const handmade: Scene[] = [];
for (const arrangement of ["row", "scatter", "ring", "grid"]) for (let k = arrangement === "ring" ? 3 : 1; k <= 9; k++) for (let salt = 0; salt < 6; salt++) handmade.push({ arrangement, elements: elements(k, salt) });
for (let salt = 0; salt < 9; salt++) handmade.push({ arrangement: "single", elements: elements(1, salt) });
for (let k = 2; k <= 9; k++) {
  for (let salt = 0; salt < 6; salt++) {
    const els = elements(k, salt);
    handmade.push({ arrangement: "overlap", elements: els, pairs: [[0, 1], ...(k >= 4 ? ([[2, 3]] as [number, number][]) : [])] });
    handmade.push({ arrangement: "linked", elements: els, pairs: [[0, k - 1], ...(k >= 4 ? ([[1, 2]] as [number, number][]) : [])] });
    handmade.push({ arrangement: "pair", elements: elements(2, salt) });
  }
}
for (let k = 1; k <= 8; k++) {
  for (let f = 0; f < SHAPES.length; f++) {
    for (const fill of FILLS) {
      const frame = { glyph: SHAPES[f] as string, colour: "teal", fill, size: "large" as const, turn: (f % 4) * 45, mirror: f % 3 === 0 };
      handmade.push({ arrangement: "nested", elements: [frame, ...elements(k, f).map((e) => ({ ...e, size: SIZES[(k + f) % 2] }))] });
    }
  }
}
/** Coordinates are rounded to 3 decimals. */
const TOL = 2e-3;

const allScenes = [...realScenes, ...handmade];
const arrangementsSeen = (list: Scene[]) => new Set(list.map((s) => s.arrangement));

/** Units of a scene as the engine counts them. */
const units = (s: Scene) => (s.arrangement === "nested" ? s.elements.length - 1 : s.elements.length);
const engineExtent = (item: DrawItem, scene: Scene) => {
  const el = item.role === "frame" ? 1 : units(scene);
  return INNER * elementExtent(scene.arrangement, el, item.size) * (scene.arrangement === "nested" && item.role === "content" ? 0.85 : 1);
};

function checkInFrame(l: SceneLayout) {
  for (const it of l.items) {
    expect(it.cx - it.reach).toBeGreaterThanOrEqual(-TOL);
    expect(it.cx + it.reach).toBeLessThanOrEqual(FRAME + TOL);
    expect(it.cy - it.reach).toBeGreaterThanOrEqual(-TOL);
    expect(it.cy + it.reach).toBeLessThanOrEqual(FRAME + TOL);
    // the box of every element stays inside the padded area
    expect(it.cx - it.extent / 2).toBeGreaterThanOrEqual(PAD - TOL);
    expect(it.cx + it.extent / 2).toBeLessThanOrEqual(FRAME - PAD + TOL);
    expect(it.cy - it.extent / 2).toBeGreaterThanOrEqual(PAD - TOL);
    expect(it.cy + it.extent / 2).toBeLessThanOrEqual(FRAME - PAD + TOL);
  }
}

describe("scene layout", () => {
  test("the generator provides scenes of the main arrangements", () => {
    expect(realScenes.length).toBeGreaterThan(100);
    const seen = arrangementsSeen(realScenes);
    for (const a of ["row", "single"]) expect(seen.has(a)).toBe(true);
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  test("every element is inside the frame", () => {
    for (const s of allScenes) checkInFrame(layoutScene(s, dict, c.ctx.ix));
  });

  test("extent is never smaller than the engine's (nested contents: the frame's inner share, at least MIN_SHRINK)", () => {
    let nestedMin = 1;
    for (const s of allScenes) {
      const l = layoutScene(s, dict, c.ctx.ix);
      expect(l.items.length).toBe(s.arrangement === "split" ? 1 : s.elements.length);
      for (const it of l.items) {
        const want = engineExtent(it, s);
        if (s.arrangement === "nested" && it.role === "content") {
          nestedMin = Math.min(nestedMin, it.extent / want);
          expect(it.extent).toBeGreaterThanOrEqual(want * MIN_SHRINK - TOL);
          expect(it.extent).toBeLessThanOrEqual(want + TOL);
        } else expect(it.extent).toBeGreaterThanOrEqual(want - TOL);
      }
    }
    expect(nestedMin).toBeGreaterThan(MIN_SHRINK - 0.01);
  });

  test("sizes small < medium < large at the same unit count", () => {
    for (const k of [1, 2, 4, 5, 9]) {
      const ext = SIZES.map((size) => layoutScene({ arrangement: "grid", elements: Array.from({ length: k }, () => ({ glyph: "square", size })) }, dict, c.ctx.ix).items[0]!.extent);
      expect(ext[0]!).toBeLessThan(ext[1]!);
      expect(ext[1]!).toBeLessThan(ext[2]!);
      expect(ext[0]! / ext[2]!).toBeCloseTo(sizeFactor("small"), 3);
      expect(ext[1]! / ext[2]!).toBeCloseTo(sizeFactor("medium"), 3);
    }
  });

  test("elements do not overlap unless the arrangement says so", () => {
    for (const s of allScenes) {
      const l = layoutScene(s, dict, c.ctx.ix);
      const pairs = new Set((s.pairs ?? []).map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
      const content = l.items.filter((it) => it.role === "content");
      for (let i = 0; i < content.length; i++) {
        for (let j = i + 1; j < content.length; j++) {
          const a = content[i]!;
          const b = content[j]!;
          const gap = Math.hypot(a.cx - b.cx, a.cy - b.cy) - (a.extent + b.extent) / 2;
          if (s.arrangement === "overlap" && pairs.has(`${a.index}-${b.index}`)) {
            expect(gap).toBeLessThan(0);
            // about 30% of the smaller extent
            expect(-gap).toBeGreaterThan(0.2 * Math.min(a.extent, b.extent));
            expect(-gap).toBeLessThan(0.4 * Math.min(a.extent, b.extent));
          } else expect(gap).toBeGreaterThanOrEqual(-TOL);
        }
      }
    }
  });

  test("overlap: pairs overlap even when other elements are present, and only the pairs", () => {
    let unintended = 0;
    for (const s of handmade.filter((x) => x.arrangement === "overlap")) {
      const l = layoutScene(s, dict, c.ctx.ix);
      expect(l.items.length).toBe(s.elements.length);
      for (let i = 0; i < l.items.length; i++) for (let j = i + 1; j < l.items.length; j++) {
        const paired = (s.pairs ?? []).some(([a, b]) => (a === i && b === j) || (a === j && b === i));
        const gap = Math.hypot(l.items[i]!.cx - l.items[j]!.cx, l.items[i]!.cy - l.items[j]!.cy) - (l.items[i]!.extent + l.items[j]!.extent) / 2;
        if (!paired && gap < -TOL) unintended++;
      }
    }
    expect(unintended).toBe(0);
  });

  test("nested: the contents lie inside the frame's box; the frame comes first", () => {
    for (const s of allScenes.filter((x) => x.arrangement === "nested")) {
      const l = layoutScene(s, dict, c.ctx.ix);
      const [frame, ...rest] = l.items;
      expect(frame!.role).toBe("frame");
      expect(frame!.extent).toBeCloseTo(INNER * sizeFactor(frame!.size), 2);
      for (const it of rest) {
        expect(it.role).toBe("content");
        expect(Math.abs(it.cx - frame!.cx) + it.extent / 2).toBeLessThanOrEqual(frame!.extent / 2 + TOL);
        expect(Math.abs(it.cy - frame!.cy) + it.extent / 2).toBeLessThanOrEqual(frame!.extent / 2 + TOL);
      }
    }
  });

  test("linked: one line per pair, from centre to centre, no line through a third element of a small scene", () => {
    for (const s of allScenes.filter((x) => x.arrangement === "linked")) {
      const l = layoutScene(s, dict, c.ctx.ix);
      expect(l.lines.length).toBe((s.pairs ?? []).length);
      (s.pairs ?? []).forEach(([a, b], i) => {
        const line = l.lines[i]!;
        expect(line.x1).toBeCloseTo(l.items[a]!.cx, 2);
        expect(line.y2).toBeCloseTo(l.items[b]!.cy, 2);
      });
    }
    const four = layoutScene({ arrangement: "linked", elements: elements(4, 1), pairs: [[0, 3], [1, 2]] }, dict, c.ctx.ix);
    for (const line of four.lines) {
      for (const it of four.items) {
        const onLine = (it.cx === line.x1 && it.cy === line.y1) || (it.cx === line.x2 && it.cy === line.y2);
        if (onLine) continue;
        const dx = line.x2 - line.x1;
        const dy = line.y2 - line.y1;
        const t = Math.max(0, Math.min(1, ((it.cx - line.x1) * dx + (it.cy - line.y1) * dy) / (dx * dx + dy * dy)));
        expect(Math.hypot(it.cx - line.x1 - t * dx, it.cy - line.y1 - t * dy)).toBeGreaterThanOrEqual(it.extent * 0.5);
      }
    }
  });

  test("split: two regions, one shaded, a cut line", () => {
    const outline = c.ctx.ix.shapes[c.ctx.ix.sIdx.get("triangle") as number]!.outline;
    expect(outline).toBe("builtin:triangle");
    const shapes = ["triangle", "square", "hexagon"];
    for (const glyph of shapes) {
      const cutId = cutOf(glyph);
      for (const shaded of [0, 1] as const) {
        const l = layoutScene({ arrangement: "split", elements: [{ glyph, colour: "red", size: "large", turn: 90 }], split: { cut: cutId, shaded } }, dict, c.ctx.ix);
        const it = l.items[0]!;
        expect(it.split).not.toBeNull();
        expect(it.split!.shaded).toBe(shaded);
        expect(it.split!.regions[0].length).toBeGreaterThanOrEqual(3);
        expect(it.split!.regions[1].length).toBeGreaterThanOrEqual(3);
        expect(it.split!.cut[0]).not.toEqual(it.split!.cut[1]);
        expect(it.extent).toBeCloseTo(INNER, 3);
      }
    }
  });

  test("pictogram tint: natural artwork without a colour, ink tint when it has no natural colour, tint with a colour", () => {
    const ix = c.ctx.ix;
    const withNatural = Object.entries(dict.pictograms ?? {}).find(([, d]) => d.natural_colours.length === 1 && d.recolourable)!;
    const without = Object.entries(dict.pictograms ?? {}).find(([, d]) => d.natural_colours.length === 0 && d.recolourable)!;
    const fixed = Object.entries(dict.pictograms ?? {}).find(([, d]) => !d.recolourable)!;
    const draw = (glyph: string, colour?: string) => layoutScene({ arrangement: "single", elements: [{ glyph, colour }] }, dict, ix).items[0]!;
    expect(draw(withNatural[0]).tint).toBe("none");
    expect(draw(withNatural[0], withNatural[1].natural_colours[0]).tint).toBe("none");
    const other = COLOURS.find((x) => x !== withNatural[1].natural_colours[0])!;
    expect(draw(withNatural[0], other)).toMatchObject({ tint: "duotone", colour: dict.colours![other]!.hex });
    expect(draw(without[0])).toMatchObject({ tint: "duotone", colour: null });
    expect(draw(without[0], "red")).toMatchObject({ tint: "duotone", colour: "#D93526" });
    expect(draw(fixed[0]).tint).toBe("none");
    expect(draw(without[0]).emoji).toBe(without[1].asset);
  });

  test("equal pictures are drawn alike: element order of an unordered scene never shows", () => {
    for (const s of allScenes.filter((x) => ["row", "scatter", "ring", "grid"].includes(x.arrangement))) {
      const a = JSON.stringify(layoutScene(s, dict, c.ctx.ix));
      const b = JSON.stringify(layoutScene({ ...s, elements: s.elements.slice().reverse() }, dict, c.ctx.ix));
      expect(b).toBe(a);
    }
  });

  test("the layout is deterministic", () => {
    for (const s of allScenes) {
      expect(JSON.stringify(layoutScene(s, dict, c.ctx.ix))).toBe(JSON.stringify(layoutScene(JSON.parse(JSON.stringify(s)), dict, c.ctx.ix)));
    }
  });

  test("every option of a real puzzle fits the same frame with the same padding", () => {
    for (let t = 1; t <= 8; t++) {
      for (const mode of ["P", "PCS", "S"] as Mode[]) {
        const p = generate(c, { tier: `T${t}`, seed: 100 + t, options: 4, mode, accept_limited: true });
        if (isEngineError(p)) continue;
        for (const o of p.options) checkInFrame(layoutScene(o, dict, c.ctx.ix));
      }
    }
  });

  test("lattice: cols = ceil(sqrt k), short last row centred, inside the unit square", () => {
    for (let k = 1; k <= 9; k++) {
      const lat = latticeCells(k);
      expect(lat.cols).toBe(Math.ceil(Math.sqrt(k)));
      expect(lat.rows).toBe(Math.ceil(k / lat.cols));
      expect(lat.cells.length).toBe(k);
      expect(lat.cell).toBeCloseTo(1 / lat.cols, 9);
      for (const cell of lat.cells) {
        expect(cell.x - lat.cell / 2).toBeGreaterThanOrEqual(-1e-9);
        expect(cell.x + lat.cell / 2).toBeLessThanOrEqual(1 + 1e-9);
        expect(cell.y - lat.cell / 2).toBeGreaterThanOrEqual(-1e-9);
        expect(cell.y + lat.cell / 2).toBeLessThanOrEqual(1 + 1e-9);
      }
      const mean = lat.cells.reduce((s, cell) => s + cell.x, 0) / k;
      expect(mean).toBeCloseTo(0.5, 9);
    }
    expect(latticeCells(2).cells.map((x) => x.y)).toEqual([0.5, 0.5]);
  });

  test("ring is a ring up to what fits and falls back to the lattice beyond", () => {
    const small = layoutScene({ arrangement: "ring", elements: Array.from({ length: 6 }, () => ({ glyph: "circle", size: "small" as const })) }, dict, c.ctx.ix);
    const radii = small.items.map((it) => Math.hypot(it.cx - 50, it.cy - 50));
    for (const r of radii) expect(r).toBeCloseTo(radii[0]!, 2);
    expect(radii[0]!).toBeGreaterThan(10);
    const big = layoutScene({ arrangement: "ring", elements: Array.from({ length: 8 }, () => ({ glyph: "circle", size: "large" as const })) }, dict, c.ctx.ix);
    expect(new Set(big.items.map((it) => Math.round(Math.hypot(it.cx - 50, it.cy - 50)))).size).toBeGreaterThan(1);
  });
});

function cutOf(glyph: string): string {
  return cutsFor(dict.shapes![glyph]!.outline)[0]!.id;
}

describe("board layout", () => {
  const sizes: [number, number][] = [[360, 640], [390, 844], [844, 390], [1024, 768], [768, 1024], [320, 480], [1280, 500]];

  test("tiles are square, fit the box, do not overlap, rows are centred", () => {
    for (const [w, h] of sizes) {
      for (let n = 4; n <= 8; n++) {
        const b = boardLayout(w, h, n, 44);
        expect(b.rows.reduce((a, r) => a + r, 0)).toBe(n);
        expect(b.positions.length).toBe(n);
        expect(b.gap).toBeCloseTo(Math.max(8, Math.min(w, h) * 0.035), 9);
        expect(b.tile).toBeLessThanOrEqual(260);
        let i = 0;
        for (const count of b.rows) {
          const row = b.positions.slice(i, i + count);
          i += count;
          expect(row[0]!.x).toBeGreaterThanOrEqual(-TOL);
          expect(row[count - 1]!.x + b.tile).toBeLessThanOrEqual(w + TOL);
          // centred
          expect(row[0]!.x + (row[count - 1]!.x + b.tile - row[0]!.x) / 2).toBeCloseTo(w / 2, 6);
          for (const p of row) expect(p.y).toBeCloseTo(row[0]!.y, 9);
        }
        const top = b.positions[0]!.y;
        const bottom = b.positions[n - 1]!.y + b.tile;
        expect(top).toBeGreaterThanOrEqual(-TOL);
        expect(bottom).toBeLessThanOrEqual(h + TOL);
        expect((top + bottom) / 2).toBeCloseTo(h / 2, 6);
        for (let a = 0; a < n; a++) {
          for (let d = a + 1; d < n; d++) {
            const pa = b.positions[a]!;
            const pd = b.positions[d]!;
            const sepX = Math.abs(pa.x - pd.x) >= b.tile + b.gap - TOL;
            const sepY = Math.abs(pa.y - pd.y) >= b.tile + b.gap - TOL;
            expect(sepX || sepY).toBe(true);
          }
        }
      }
    }
  });

  test("tiles are at least 44 on the phone sizes", () => {
    for (const [w, h] of [[360, 640], [390, 844], [844, 390]] as [number, number][]) {
      // the phone's play area is the viewport minus the header: allow 120px
      for (let n = 4; n <= 8; n++) {
        const b = boardLayout(w, h - 120, n, 44);
        expect(b.ok).toBe(true);
        expect(b.tile).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("portrait picks the transposed structure when it is larger", () => {
    expect(boardLayout(360, 640, 5, 44).rows).toEqual([2, 2, 1]);
    expect(boardLayout(360, 640, 7, 44).rows).toEqual([2, 2, 2, 1]);
    expect(boardLayout(360, 640, 8, 44).rows).toEqual([2, 2, 2, 2]);
    expect(boardLayout(360, 640, 6, 44).rows).toEqual([2, 2, 2]);
    expect(boardLayout(360, 640, 4, 44).rows).toEqual([2, 2]);
    expect(boardLayout(844, 390, 8, 44).rows).toEqual([4, 4]);
    expect(boardLayout(844, 390, 5, 44).rows).toEqual([3, 2]);
    expect(boardLayout(1024, 768, 7, 44).rows).toEqual([4, 3]);
    expect(boardLayout(768, 1024, 7, 44).rows).toEqual([2, 2, 2, 1]);
  });

  test("the larger tile wins and the tile is capped", () => {
    for (const [w, h] of sizes) {
      for (let n = 4; n <= 8; n++) {
        const b = boardLayout(w, h, n, 44);
        expect(b.tile).toBeGreaterThan(0);
      }
    }
    expect(boardLayout(2000, 2000, 4, 44).tile).toBe(260);
    expect(boardLayout(2000, 2000, 4, 44, 300).tile).toBe(300);
    expect(boardLayout(100, 100, 8, 44).ok).toBe(false);
  });
});
