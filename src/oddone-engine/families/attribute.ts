/** Single attribute: "all but one are red / round / small / striped / turned". */
import { colourDistance01, meanOver, ordinalDistance } from "../distance";
import { colourName, labelOf } from "../index-dict";
import { defineFamily, fill, uniformKey, type FacetDef, type Templates } from "../rules";
import { visibleColour, type CElement, type CScene } from "../scene";
import { word } from "../words";

const SIZES = ["small", "medium", "large"];
const FILLS = ["solid", "outline", "striped"];
export const TURNS = [0, 45, 90, 135, 180, 225, 270, 315];

type Attr = "colour" | "shape" | "size" | "fill" | "turn";
const COST: Record<Attr, number> = { colour: 1, shape: 1, size: 1.5, fill: 1.5, turn: 2 };

const TEMPLATES: Record<string, Templates> = {
  en: { all: "The others are all {value} ({what}); this one is {odd}." },
  de: { all: "Die anderen sind alle {value} ({what}); dieses ist {odd}." },
};

export function attrOf(facetId: string): Attr {
  return facetId.slice(facetId.indexOf(":") + 1) as Attr;
}

/** Elements an `attr:` facet reads: the contents of a nested scene, or all elements. */
export function contentsOf(s: CScene): CElement[] {
  return s.arrangement === "nested" ? s.els.slice(1) : s.els;
}

/** The frame of a nested scene, read by the `frame:` facets. */
export function frameOf(s: CScene): CElement | null {
  return s.arrangement === "nested" ? (s.els[0] as CElement) : null;
}

export const attributeFamily = defineFamily({
  id: "single_attribute",
  facets(ix) {
    const make = (prefix: "attr" | "frame", attr: Attr, key: (els: CElement[]) => string, values: () => string[]): FacetDef => ({
      id: `${prefix}:${attr}`,
      family: "single_attribute",
      boolean: false,
      negative: ["none", "na"],
      minRank: 2,
      knowledge: false,
      key: (s) => {
        if (prefix === "frame") {
          const f = frameOf(s);
          return f ? key([f]) : "na";
        }
        return key(contentsOf(s));
      },
      values,
      cost: () => COST[attr],
    });
    const out: FacetDef[] = [];
    for (const prefix of ["attr", "frame"] as const) {
      out.push(
        make(prefix, "colour", (els) => uniformKey(els.map((e) => visibleColour(ix, e) ?? "none")), () => [...ix.cIds, "none"]),
        make(prefix, "shape", (els) => uniformKey(els.filter((e) => e.kind === "shape").map((e) => e.glyph)), () => [...ix.sIds]),
        make(prefix, "size", (els) => uniformKey(els.map((e) => e.size)), () => SIZES),
        make(prefix, "fill", (els) => uniformKey(els.map((e) => e.fill)), () => FILLS),
        make(prefix, "turn", (els) => uniformKey(els.map((e) => String(e.turn))), () => TURNS.map(String)),
      );
    }
    return out;
  },
  describe(facet, value) {
    return { attribute: attrOf(facet.id), part: facet.id.startsWith("frame:") ? "frame" : "content", value };
  },
  explain(facet, value, ctx, odd, locale) {
    const attr = attrOf(facet.id);
    const dict = ctx.ix.dict;
    const show = (v: string | null): string => {
      if (v === null || v === "none") return word(locale, "none");
      if (attr === "colour") return colourName(dict, v, locale);
      if (attr === "shape") return labelOf(dict, v, locale);
      if (attr === "turn") return word(locale, "degrees", { n: v });
      return word(locale, v);
    };
    const oddKey = facet.key(odd, ctx.ix);
    const oddText = oddKey !== null && oddKey.startsWith("mixed:") ? oddKey.slice(6).split("+").map(show).join(", ") : show(oddKey);
    return fill(TEMPLATES, "all", locale, { value: show(value), odd: oddText, what: word(locale, attr) });
  },
  subtlety(facet, value, ctx, odd, others) {
    const attr = attrOf(facet.id);
    const oddKey = facet.key(odd, ctx.ix) ?? "";
    const ix = ctx.ix;
    switch (attr) {
      case "colour":
        return colourDistance01(ix, value === "none" ? null : value, oddKey === "none" ? null : oddKey);
      case "size":
        return ordinalDistance(SIZES, value, oddKey);
      case "fill":
        return ordinalDistance(FILLS, value, oddKey);
      case "turn": {
        const d = Math.abs(Number(value) - Number(oddKey)) % 360;
        return Math.min(d, 360 - d) / 180;
      }
      default:
        return meanOver(others, odd, (o, other) => {
          const a = ix.sIdx.get(value);
          const b = ix.sIdx.get(oddKey);
          if (a === undefined || b === undefined || o === other) return 1;
          return Math.min(1, 0.3 + Math.abs(ix.shapes[a].sides - ix.shapes[b].sides) / 10);
        });
    }
  },
});
