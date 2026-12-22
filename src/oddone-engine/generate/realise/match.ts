/** Within-option match: inner colour = outer colour, inner shape = outer shape, natural colour, dots = sides. */
import { colourClique, pictoPool, shapePool, spreadPick, unitPool } from "../kit";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, makeDraft, specsFor, unitRange } from "./common";
import type { FrameSpec } from "../types";

export type Kind = "colour" | "shape" | "natural" | "count-sides";

/** The matches the mode allows (before the tier's rank is considered). */
export function matchKinds(plan: Plan): Kind[] {
  const out: Kind[] = [];
  if (plan.hasC && !plan.colourFree && plan.hasS && !plan.hasP) out.push("colour");
  if (plan.hasS && !plan.hasP) out.push("shape", "count-sides");
  if (plan.hasP && plan.hasC && !plan.colourFree) out.push("natural");
  if (plan.hasP && plan.hasS && plan.hasC && !plan.colourFree) out.push("colour");
  return out;
}

export const matchRealiser: Realiser = {
  family: "within_option_match",
  supports: (mode) => (mode.includes("S") && !mode.includes("P")) || (mode.includes("P") && mode.includes("C")),
  pick(plan: Plan): Draft | null {
    const ks = matchKinds(plan).filter((k) => plan.tier.rank >= 6 || k === "colour" || k === "shape");
    if (ks.length === 0) return null;
    const kind = plan.rng.pickWeighted(ks, (k) => plan.history.weight("match", k));
    plan.history.note("match", kind);
    switch (kind) {
      case "colour":
        return nestedColour(plan);
      case "shape":
        return nestedShape(plan);
      case "natural":
        return natural(plan);
      default:
        return countSides(plan);
    }
  },
};

function outerFrame(plan: Plan, glyph: string, colour: string | null): FrameSpec {
  return { glyph, colour, fill: "outline", size: "large", turn: 0, mirror: false };
}

/** Colours for the options so that exactly one option besides the odd one stands alone: n - 2 share one, one has another. */
function colourPattern(plan: Plan): { main: string; side: string; mismatch: string } | null {
  const c = colourClique(plan, 3);
  return c ? { main: c[0] as string, side: c[1] as string, mismatch: c[2] as string } : null;
}

function nestedColour(plan: Plan): Draft | null {
  const rng = plan.rng;
  const pat = colourPattern(plan);
  if (!pat) return null;
  const k = Math.max(1, unitRange(plan, true)[0]);
  const framePool = shapePool(plan, { symmetric: true }).map((i) => plan.ix.sIds[i] as string);
  const sets = plan.hasP ? carrierSets(plan, plan.n, k, unitPool(plan), true) : carrierSets(plan, plan.n, k, shapePool(plan).map((i) => plan.ix.sIds[i] as string), true);
  if (!sets || framePool.length === 0) return null;
  const sideIdx = rng.pick(Array.from({ length: plan.n }, (_, i) => i).filter((i) => i !== plan.odd));
  const specs = specsFor(plan, sets, outerFrame(plan, rng.pick(framePool), pat.main));
  specs.forEach((s, i) => {
    const outer = i === sideIdx ? pat.side : pat.main;
    (s.frame as FrameSpec).colour = outer;
    s.colour = i === plan.odd ? pat.mismatch : outer;
    s.fill = "solid";
  });
  const rule = { family: "within_option_match" as const, facet: "match:colour", value: "1" };
  return makeDraft("within_option_match", rule, specs, new Set<NoiseId>(["colour", "frame_colour", "frame_fill", "fill"]), () => false);
}

function nestedShape(plan: Plan): Draft | null {
  const rng = plan.rng;
  const shapes = shapePool(plan, { symmetric: true }).map((i) => plan.ix.sIds[i] as string);
  if (shapes.length < 3) return null;
  // every option has its own shape, so that the shape of the options never forms a group by accident
  const own = shapes.length >= plan.n ? rng.sample(shapes, plan.n) : Array.from({ length: plan.n }, () => rng.pick(shapes));
  const specs = specsFor(
    plan,
    own.map((g) => [g]),
    outerFrame(plan, own[0] as string, plan.hasC ? plan.baseColour : null),
  );
  specs.forEach((s, i) => {
    (s.frame as FrameSpec).glyph = own[i] as string;
    if (i === plan.odd) s.glyphs = [rng.pick(shapes.filter((x) => x !== own[i]))];
    s.fill = "solid";
    s.size = "small";
  });
  const rule = { family: "within_option_match" as const, facet: "match:shape", value: "1" };
  return makeDraft("within_option_match", rule, specs, new Set<NoiseId>(["frame_shape", "frame_fill", "fill", "size"]), () => false);
}

function natural(plan: Plan): Draft | null {
  const ix = plan.ix;
  const rng = plan.rng;
  // pictograms with a natural colour, spread over natural colours so that no colour stands out
  const pool = pictoPool(plan, { recolourable: true }).filter((i) => ix.pictos[i].natural_colours.length > 0);
  if (pool.length < plan.n) return null;
  const picks = spreadPick(rng, pool, plan.n, (i) => ix.pictos[i].natural_colours.join("+"));
  if (picks.length < plan.n) return null;
  const ids = rng.shuffle(picks.map((i) => ix.pIds[i] as string));
  const specs = specsFor(
    plan,
    ids.map((g) => [g]),
  );
  const oddPic = ix.pictos[ix.pIdx.get(ids[plan.odd] as string) as number]!;
  const clique = colourClique(plan, 2, [], oddPic.natural_colours);
  if (!clique) return null;
  const candidate = clique.find((c) => !oddPic.natural_colours.includes(c));
  if (!candidate) return null;
  (specs[plan.odd] as Spec).colour = candidate;
  const rule = { family: "within_option_match" as const, facet: "match:natural", value: "1" };
  return makeDraft("within_option_match", rule, specs, new Set<NoiseId>(["colour", "frame_colour"]), () => false);
}

function countSides(plan: Plan): Draft | null {
  const rng = plan.rng;
  const ix = plan.ix;
  const [, hi] = plan.tier.elements;
  const maxDots = Math.min(8, hi - 1);
  const shapes = ix.sIds.filter((s) => {
    const sides = ix.shapes[ix.sIdx.get(s) as number]!.sides;
    return sides >= 3 && sides <= maxDots;
  });
  if (shapes.length < 3) return null;
  const frames = spreadPick(rng, shapes, plan.n, (s) => String(ix.shapes[ix.sIdx.get(s) as number]!.sides));
  if (frames.length < plan.n) return null;
  const specs = specsFor(
    plan,
    frames.map(() => []),
    outerFrame(plan, frames[0] as string, plan.hasC ? plan.baseColour : null),
  );
  specs.forEach((s, i) => {
    const frame = s.frame as FrameSpec;
    frame.glyph = frames[i] as string;
    const sides = ix.shapes[ix.sIdx.get(frames[i] as string) as number]!.sides;
    let dots = sides;
    if (i === plan.odd) {
      const alt = [sides - 2, sides - 1, sides + 1, sides + 2].filter((d) => d >= 1 && d <= maxDots && d !== sides);
      dots = rng.pick(alt);
    }
    s.glyphs = Array(dots).fill("swatch");
    s.colour = plan.hasC ? plan.baseColour : null;
    s.size = "small";
  });
  const rule = { family: "within_option_match" as const, facet: "match:count-sides", value: "1" };
  return makeDraft("within_option_match", rule, specs, new Set<NoiseId>(["frame_shape", "count", "size"]), () => false);
}
