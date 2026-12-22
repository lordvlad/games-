/** Single attribute: n - 1 options share a colour / shape / size / fill / turn, one has another value. */
import { TURNS } from "../../families/attribute";
import { colourDistance01, glyphIdDistance, ordinalDistance } from "../../distance";
import { colourClique, FILL_VALUES, legibleSizes, preferInRange, shapePool, SIZE_VALUES, unitPool } from "../kit";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, frameBase, makeDraft, redrawGlyphs, specsFor, unitsPerOption } from "./common";

type Attr = "colour" | "shape" | "size" | "fill" | "turn";

function candidates(plan: Plan): Attr[] {
  if (plan.hasW) return plan.hasC && !plan.colourFree ? ["colour"] : [];
  const out: Attr[] = ["size"];
  if (plan.hasC && !plan.colourFree) out.push("colour");
  if (plan.hasS && (plan.framed || plan.unitKind === "shape")) out.push("shape");
  if (plan.framed || plan.unitKind === "shape" || plan.unitKind === "swatch") out.push("fill");
  if (plan.unitKind !== "swatch" && !plan.framed) out.push("turn");
  return out;
}

function orderedPairs(values: readonly string[]): [string, string][] {
  const out: [string, string][] = [];
  for (const a of values) for (const b of values) if (a !== b) out.push([a, b]);
  return out;
}

function lockedFor(attr: Attr): Set<NoiseId> {
  switch (attr) {
    case "colour":
      return new Set<NoiseId>(["colour", "frame_colour"]);
    case "shape":
      return new Set<NoiseId>(["frame_shape"]);
    case "size":
      return new Set<NoiseId>(["size"]);
    case "fill":
      return new Set<NoiseId>(["fill", "frame_fill"]);
    case "turn":
      return new Set<NoiseId>(["turn"]);
  }
}

export const attributeRealiser: Realiser = {
  family: "single_attribute",
  // words have one size and are never turned or filled: only the colour of WC is an attribute of a word
  supports: (mode) => mode !== "W",
  pick(plan: Plan): Draft | null {
    const ix = plan.ix;
    const rng = plan.rng;
    const choices = candidates(plan);
    if (choices.length === 0) return null;
    const attr = rng.pickWeighted(choices, (a) => plan.history.weight("attr", a));
    const k = unitsPerOption(plan);
    let pool = unitPool(plan);
    if (attr === "turn") {
      // only glyphs with rotation order 1 make every turn visible
      pool = pool.filter((g) => {
        const p = ix.pIdx.get(g);
        if (p !== undefined) return ix.pictos[p].rotation_order === 1;
        const s = ix.sIdx.get(g);
        return s !== undefined && ix.shapes[s].rotation_order === 1;
      });
    }
    // carriers
    let sets: string[][] | null;
    const shapeUnits = attr === "shape" && plan.unitKind === "shape";
    if (plan.unitKind === "swatch") sets = Array.from({ length: plan.n }, () => ["swatch"]);
    else if (shapeUnits) sets = null; // the shape itself is the rule: set below
    else sets = carrierSets(plan, plan.n, k, pool, true);
    if (!shapeUnits && !sets) return null;

    // swatches: variety has to come from colour unless colour is the rule
    let swatchColours: string[] | null = null;
    if (plan.unitKind === "swatch" && attr !== "colour") {
      swatchColours = colourClique(plan, plan.n);
      if (!swatchColours) return null;
    }
    const baseSets = sets ?? Array.from({ length: plan.n }, () => []);
    const specs: Spec[] = specsFor(plan, baseSets, plan.framed ? frameBase(plan) : null);
    const frameRule = plan.framed && (attr === "shape" || attr === "fill" || (attr === "colour" && rng.bool(0.5)));

    let value: string;
    let oddValue: string;
    switch (attr) {
      case "colour": {
        const pairs: [string, string][] = [];
        for (let t = 0; t < 12; t++) {
          const c = colourClique(plan, 2);
          if (c) pairs.push([c[0] as string, c[1] as string]);
        }
        if (pairs.length === 0) return null;
        [value, oddValue] = rng.pick(preferInRange(plan, pairs, ([a, b]) => colourDistance01(ix, a, b)));
        break;
      }
      case "shape": {
        const ids = plan.framed ? ix.sIds : shapePool(plan).map((i) => ix.sIds[i] as string);
        [value, oddValue] = rng.pick(preferInRange(plan, orderedPairs(ids), ([a, b]) => glyphIdDistance(ix, a, b)));
        break;
      }
      case "size": {
        const sizes: string[] = legibleSizes(plan.unitKind, k, plan.framed).filter((x) => !plan.framed || x !== "large");
        if (sizes.length < 2) return null;
        [value, oddValue] = rng.pick(preferInRange(plan, orderedPairs(sizes), ([a, b]) => ordinalDistance(SIZE_VALUES, a, b)));
        break;
      }
      case "fill":
        [value, oddValue] = rng.pick(preferInRange(plan, orderedPairs([...FILL_VALUES]), ([a, b]) => ordinalDistance(FILL_VALUES, a, b)));
        break;
      default:
        [value, oddValue] = rng.pick(
          preferInRange(plan, orderedPairs(TURNS.slice(1).map(String)), ([a, b]) => {
            const d = Math.abs(Number(a) - Number(b)) % 360;
            return Math.min(d, 360 - d) / 180;
          }),
        );
    }
    specs.forEach((s, i) => {
      const v = i === plan.odd ? oddValue : value;
      if (swatchColours) s.colour = swatchColours[i] as string;
      switch (attr) {
        case "colour":
          if (frameRule && s.frame) s.frame.colour = v;
          else s.colour = v;
          break;
        case "shape":
          if (frameRule && s.frame) s.frame.glyph = v;
          else s.glyphs = Array(k).fill(v);
          break;
        case "size":
          s.size = v as Spec["size"];
          break;
        case "fill":
          if (frameRule && s.frame) s.frame.fill = v as Spec["fill"];
          else s.fill = v as Spec["fill"];
          break;
        default:
          s.turn = Number(v);
      }
    });
    const rule = { family: "single_attribute" as const, facet: `${frameRule ? "frame" : "attr"}:${attr}`, value };
    const free = sets !== null && plan.unitKind !== "swatch";
    return makeDraft("single_attribute", rule, specs, lockedFor(attr), (index) => free && redrawGlyphs(plan, specs, pool, k, index));
  },
};
