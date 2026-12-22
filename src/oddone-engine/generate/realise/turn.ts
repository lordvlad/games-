/**
 * Turn or mirror. Turn: n - 1 options show the same figure in different turns, the odd one is a different figure. Mirror: all
 * options show one-sided figures turned at random, n - 1 the right way round and the odd one as a mirror image.
 */
import { TURNS } from "../../families/attribute";
import { unitPool } from "../kit";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, groupAtLevel, makeDraft, specsFor, unitsPerOption } from "./common";

function turnableOrder1(plan: Plan, pool: string[]): string[] {
  const ix = plan.ix;
  return pool.filter((g) => {
    const p = ix.pIdx.get(g);
    if (p !== undefined) return ix.pictos[p].rotation_order === 1 && ix.pictos[p].repeatable !== false;
    const s = ix.sIdx.get(g);
    return s !== undefined && ix.shapes[s].rotation_order === 1;
  });
}

export const turnRealiser: Realiser = {
  family: "turn_mirror",
  supports: (mode) => mode !== "C" && !mode.includes("W"),
  pick(plan: Plan): Draft | null {
    const mirror = plan.tier.rank >= 7 && plan.rng.bool(0.5);
    return mirror ? pickMirror(plan) : pickTurn(plan);
  },
};

function distinctTurns(plan: Plan, count: number): number[] {
  return plan.rng.sample(TURNS, count);
}

function pickMirror(plan: Plan): Draft | null {
  const rng = plan.rng;
  const k = unitsPerOption(plan);
  const pool = turnableOrder1(plan, unitPool(plan, { chiral: true }));
  if (pool.length === 0 || plan.n > TURNS.length) return null;
  // one one-sided figure shown at n different turns: the odd option is its mirror image
  let g = rng.pick(pool);
  const turns = distinctTurns(plan, plan.n);
  const specs = specsFor(
    plan,
    Array.from({ length: plan.n }, () => Array(k).fill(g)),
  );
  specs.forEach((s, i) => {
    s.turn = turns[i] as number;
    s.mirror = i === plan.odd;
  });
  const rule = { family: "turn_mirror" as const, facet: "hand:mirror", value: "plain" };
  const redraw = (index: number | null): boolean => {
    if (index !== null) return false;
    const alt = pool.filter((x) => x !== g);
    if (alt.length === 0) return false;
    g = rng.pick(alt);
    for (const s of specs) s.glyphs = Array(k).fill(g);
    return true;
  };
  return makeDraft("turn_mirror", rule, specs, new Set<NoiseId>(["turn", "mirror"]), redraw);
}

function pickTurn(plan: Plan): Draft | null {
  // for shapes "the same glyph" is already the cheap attribute "shape": the turn rule would never be the cheapest route
  if (plan.unitKind === "shape") return null;
  const rng = plan.rng;
  const k = unitsPerOption(plan);
  const pool = turnableOrder1(plan, unitPool(plan));
  if (pool.length < 2 || plan.n - 1 > TURNS.length) return null;
  const sets = carrierSets(plan, 2, 1, pool, true);
  if (!sets) return null;
  const [g, h] = [(sets[0] as string[])[0] as string, (sets[1] as string[])[0] as string];
  const turns = distinctTurns(plan, plan.n);
  const specs = specsFor(
    plan,
    Array.from({ length: plan.n }, (_, i) => Array(k).fill(i === plan.odd ? h : g)),
  );
  specs.forEach((s, i) => (s.turn = turns[i] as number));
  const rule = { family: "turn_mirror" as const, facet: "fig:turn", value: "" };
  // the figure includes the frame: a varying frame shape would make every option a figure of its own
  const locked = new Set<NoiseId>(["turn", "mirror", "frame_shape"]);
  const redraw = (index: number | null): boolean => {
    if (index !== null && index !== plan.odd) return false;
    // the odd figure should be of the same kind as the others: same concept group, as close as possible
    let alt: string[] = [];
    for (const level of [0, 1, 2] as const) {
      alt = pool.filter((x) => x !== g && groupAtLevel(plan.ix, x, level) === groupAtLevel(plan.ix, g, level));
      if (alt.length > 0) break;
    }
    if (alt.length === 0) alt = pool.filter((x) => x !== g);
    if (alt.length === 0) return false;
    const nh = rng.pick(alt);
    (specs[plan.odd] as Spec).glyphs = Array(k).fill(nh);
    return true;
  };
  return makeDraft("turn_mirror", rule, specs, locked, redraw);
}
