/** Identity: n - 1 options show exactly the same picture, one differs in a glyph, a colour or a frame shape. */
import { colourDistance01, glyphIdDistance } from "../../distance";
import { cloneSpec, colourClique, preferInRange, unitPool } from "../kit";
import type { Plan, Realiser, Spec } from "../types";
import { carrierSets, frameBase, makeDraft, specsFor, unitsPerOption } from "./common";

interface Change {
  /** Estimated figure distance between the shared picture and the odd one. */
  distance: number;
  apply: (odd: Spec) => void;
}

export const identityRealiser: Realiser = {
  family: "identity",
  supports: () => true,
  pick(plan: Plan) {
    const ix = plan.ix;
    const rng = plan.rng;
    const k = unitsPerOption(plan);
    const pool = unitPool(plan);
    const sets = carrierSets(plan, 1, k, pool, true);
    if (!sets && plan.unitKind !== "swatch") return null;
    const frame = plan.framed ? frameBase(plan) : null;
    const base = specsFor(plan, [(sets?.[0] ?? ["swatch"]).slice()], frame)[0] as Spec;
    // everything the odd option could change, each with its estimated distance
    const changes: Change[] = [];
    if (plan.unitKind !== "swatch") {
      const spare = rng.sample(
        pool.filter((g) => !base.glyphs.includes(g)),
        40,
      );
      for (const g of spare) {
        const i = rng.int(base.glyphs.length);
        changes.push({ distance: glyphIdDistance(ix, base.glyphs[i] as string, g) / base.glyphs.length, apply: (o) => (o.glyphs[i] = g) });
      }
    }
    if (plan.hasC && !plan.colourFree) {
      const clique = colourClique(plan, 2);
      if (clique) {
        const [c1, c2] = clique as [string, string];
        changes.push({
          distance: colourDistance01(ix, c1, c2),
          apply: (o) => {
            o.colour = c2;
          },
        });
        base.colour = c1;
      }
    }
    if (frame) {
      for (const sh of rng.sample(
        ix.sIds.filter((s) => s !== frame.glyph),
        8,
      ))
        changes.push({ distance: glyphIdDistance(ix, frame.glyph, sh) / (k + 1), apply: (o) => ((o.frame as NonNullable<Spec["frame"]>).glyph = sh) });
    }
    if (changes.length === 0) return null;
    const change = rng.pick(preferInRange(plan, changes, (c) => c.distance));
    const specs = Array.from({ length: plan.n }, () => cloneSpec(base));
    change.apply(specs[plan.odd] as Spec);
    const rule = { family: "identity" as const, facet: "identity", value: "" };
    const redraw = (index: number | null): boolean => {
      if (index !== null && index !== plan.odd) return false;
      const alt = rng.pick(preferInRange(plan, changes, (c) => c.distance));
      const fresh = cloneSpec(base);
      alt.apply(fresh);
      specs[plan.odd] = fresh;
      return true;
    };
    return makeDraft("identity", rule, specs, "all", redraw);
  },
};
