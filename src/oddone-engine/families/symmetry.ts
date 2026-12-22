/** Symmetry and regions: mirror axis, turn symmetry, a shaded region touching the base, the shape of the shaded region. */
import { cutsFor, regionShapeName, splitRegions, type Region } from "../outline";
import { defineFamily, fill, type FacetDef, type Templates } from "../rules";
import { effectiveOrder, glyphHasAxis, type CScene } from "../scene";
import type { Index } from "../index-dict";

export type SymProp = "mirror_axis" | "turn_symmetry" | "region_touches_base" | "region_shape";

const TEMPLATES: Record<string, Templates> = {
  en: {
    mirror_axis: "The others all have a mirror axis; this one has none.",
    turn_symmetry: "The others all look the same after a partial turn; this one does not.",
    region_touches_base: "In the others the shaded part touches the base; in this one it does not.",
    region_shape: "In the others the shaded part is a {value}; this one is a {odd}.",
  },
  de: {
    mirror_axis: "Die anderen haben alle eine Spiegelachse; dieses hat keine.",
    turn_symmetry: "Die anderen sehen nach einer Teildrehung gleich aus; dieses nicht.",
    region_touches_base: "Bei den anderen berührt der schattierte Teil die Grundseite; bei diesem nicht.",
    region_shape: "Bei den anderen ist der schattierte Teil ein {value}; dieses ein {odd}.",
  },
};

const SYM_FACETS: Record<string, { prop: SymProp; cost: number }> = {
  "sym:axis": { prop: "mirror_axis", cost: 6 },
  "sym:rotation": { prop: "turn_symmetry", cost: 6 },
  "contact:edge": { prop: "region_touches_base", cost: 6 },
  "region:shape": { prop: "region_shape", cost: 7 },
};

const regionCache = new Map<string, Region[] | null>();

/** The shaded region of a split scene, or null when the scene is not a valid split. */
export function shadedRegion(ix: Index, s: CScene): Region | null {
  if (s.arrangement !== "split" || !s.split || s.els.length !== 1) return null;
  const el = s.els[0];
  if (!el || el.kind !== "shape") return null;
  const outline = ix.shapes[el.gi].outline;
  const ck = `${outline}@${s.split.cut}`;
  let regions = regionCache.get(ck);
  if (regions === undefined) {
    regions = splitRegions(outline, s.split.cut);
    regionCache.set(ck, regions);
  }
  return regions?.[s.split.shaded] ?? null;
}

/** Cut ids available for a shape glyph (empty for outlines that cannot be cut). */
export function shapeCuts(ix: Index, shapeIndex: number): string[] {
  return cutsFor(ix.shapes[shapeIndex].outline).map((c) => c.id);
}

function yes(b: boolean): string {
  return b ? "1" : "0";
}

export const symmetryFamily = defineFamily({
  id: "symmetry_regions",
  facets(ix) {
    const keys: Record<string, (s: CScene) => string> = {
      "sym:axis": (s) => yes(s.els.every((e) => glyphHasAxis(ix, e.kind, e.gi))),
      "sym:rotation": (s) => yes(s.els.every((e) => effectiveOrder(ix, e.kind, e.gi, e.fill) !== 1)),
      "contact:edge": (s) => {
        const r = shadedRegion(ix, s);
        return r ? yes(r.touchesBase) : "na";
      },
      "region:shape": (s) => {
        const r = shadedRegion(ix, s);
        return r ? regionShapeName(r.corners) : "na";
      },
    };
    return Object.entries(SYM_FACETS).map(([id, def]): FacetDef => {
      const categorical = id === "region:shape";
      return {
        id,
        family: "symmetry_regions",
        boolean: !categorical,
        negative: ["0", "na"],
        minRank: 6,
        knowledge: false,
        key: keys[id] as (s: CScene) => string,
        values: categorical ? () => ["triangle", "quadrilateral", "pentagon", "hexagon", "polygon"] : undefined,
        cost: () => def.cost,
      };
    });
  },
  describe(facet, value) {
    const prop = (SYM_FACETS[facet.id] as { prop: SymProp }).prop;
    const out: Record<string, string | number | boolean> = { property: prop };
    if (prop === "region_shape") out.value = value;
    return out;
  },
  explain(facet, value, ctx, odd, locale) {
    const prop = (SYM_FACETS[facet.id] as { prop: SymProp }).prop;
    return fill(TEMPLATES, prop, locale, { value, odd: facet.key(odd, ctx.ix) ?? "?" });
  },
  subtlety() {
    return 0.5;
  },
});
