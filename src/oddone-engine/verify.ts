/**
 * The independent verifier. It receives finished scenes and the dictionary, never the intended rule or answer, and finds every
 * option that can be singled out by an argument the engine knows.
 *
 * For each facet the options are grouped by value and the group sizes are read:
 *  - exactly one group has a single member -> that option is singled out;
 *  - "strong" when the other n - 1 options share one positive value, "weak" otherwise (the option merely lacks a partner, or is
 *    the only one with a property); weak arguments cost 2 more than the facet's normal cost;
 *  - no single-member group, or two or more, singles out nobody (these splits are "safe" noise).
 * Conditional rules are scanned separately. Unknown values (facts the dictionary does not state) are completed in every
 * possible way: whatever could create a disqualifying rival is reported as hidden, and `decide` rejects it.
 *
 * Nothing here imports the generator. The scene, facet and rule-evaluation primitives are shared, as the specification says.
 */
import { atomsOf, condRule, scanConditional } from "./families/conditional";
import { keyOf, type Ctx, type FacetDef, type Rule } from "./rules";
import { canonScene, puzzleProblems, sceneProblems, type CScene } from "./scene";
import type { Scene } from "./types";
import { MAX_OPTIONS, MIN_OPTIONS, VERIFIER_VERSION } from "./types";

export type Strength = "strong" | "weak" | "conditional";

export interface Singling {
  index: number;
  rule: Rule;
  strength: Strength;
  cost: number;
  /** False: only possible if unknown values turn out a particular way. */
  certain: boolean;
}

export interface Gap {
  facet: string;
  /** Options whose value the dictionary does not state. */
  options: number[];
}

export interface Verification {
  count: number;
  /** Every option that is certainly singled out, by every rule that does it. */
  singled: Singling[];
  /** Singlings that unknown values could create. */
  hidden: Singling[];
  gaps: Gap[];
  rulesTested: number;
  verifier: string;
  /** Scene problems; when present nothing was verified. */
  problems: string[];
}

export const WEAK_SURCHARGE = 2;

export function verifyScenes(ctx: Ctx, scenes: readonly CScene[]): Verification {
  const n = scenes.length;
  const singled: Singling[] = [];
  const hidden: Singling[] = [];
  const gaps: Gap[] = [];
  let tested = 0;
  const ix = ctx.ix;
  const keys: (string | null)[][] = [];

  for (const facet of ctx.facets) {
    const ks: (string | null)[] = new Array(n);
    let unknown = 0;
    for (let i = 0; i < n; i++) {
      const k = keyOf(facet, scenes[i] as CScene, ix);
      ks[i] = k;
      if (k === null) unknown++;
    }
    keys.push(ks);
    if (unknown === n) continue; // the dictionary says nothing about this facet for these options
    if (unknown === 0) {
      let same = true;
      for (let i = 1; i < n; i++) if (ks[i] !== ks[0]) same = false;
      if (same) {
        tested++;
        continue;
      }
    }
    const groups = new Map<string, number[]>();
    const unknownIdx: number[] = [];
    for (let i = 0; i < n; i++) {
      const k = ks[i] as string | null;
      if (k === null) unknownIdx.push(i);
      else {
        const g = groups.get(k);
        if (g) g.push(i);
        else groups.set(k, [i]);
      }
    }
    tested += facet.boolean ? 1 : groups.size;
    if (unknownIdx.length === 0) {
      if (groups.size < 2) continue;
      const found = singletonOf(facet, groups, n, ctx, scenes);
      if (found) singled.push({ ...found, certain: true });
    } else {
      gaps.push({ facet: facet.id, options: unknownIdx });
      for (const h of hiddenSinglings(facet, groups, unknownIdx, n, ctx, scenes)) hidden.push({ ...h, certain: false });
    }
  }

  // conditional rules
  const atoms = atomsOf(ctx, scenes, keys);
  const cond = scanConditional(atoms, n);
  tested += cond.tested;
  const cost = ctx.familyById.get("conditional")!.cost({ family: "conditional", facet: "cond", value: "1" }, ctx);
  const seen = new Set<string>();
  for (const h of cond.hits) {
    const rule = condRule(h.cond, h.then);
    const key = `${h.index}|${rule.facet}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const s: Singling = { index: h.index, rule, strength: "conditional", cost, certain: h.certain };
    (h.certain ? singled : hidden).push(s);
  }
  return { count: n, singled, hidden, gaps, rulesTested: tested, verifier: VERIFIER_VERSION, problems: [] };
}

/** The option a fully known facet singles out, if exactly one group has a single member. */
function singletonOf(facet: FacetDef, groups: Map<string, number[]>, n: number, ctx: Ctx, scenes: readonly CScene[]): Omit<Singling, "certain"> | null {
  let single: [string, number] | null = null;
  let majority: string | null = null;
  for (const [k, members] of groups) {
    if (members.length === 1) {
      if (single) return null; // two or more single-member groups single out nobody
      single = [k, members[0] as number];
    } else if (members.length === n - 1) majority = k;
  }
  if (!single) return null;
  if (majority !== null && facet.muteMajority?.includes(majority)) return null;
  return classify(facet, single[0], single[1], majority, ctx, scenes);
}

function classify(facet: FacetDef, singleKey: string, index: number, majority: string | null, ctx: Ctx, scenes: readonly CScene[]): Omit<Singling, "certain"> {
  const family = ctx.familyById.get(facet.family)!;
  if (majority !== null && !facet.negative.includes(majority)) {
    const rule: Rule = { family: facet.family, facet: facet.id, value: majority };
    return { index, rule, strength: "strong", cost: family.cost(rule, ctx, scenes[index]) };
  }
  const rule: Rule = { family: facet.family, facet: facet.id, value: singleKey };
  return { index, rule, strength: "weak", cost: family.cost(rule, ctx) + WEAK_SURCHARGE };
}

/**
 * Singlings that filling in unknown values could create. Boolean facets are completed exhaustively; for other facets the
 * unknown options may take any value, including a fresh one, which is settled by counting.
 */
function hiddenSinglings(facet: FacetDef, groups: Map<string, number[]>, unknownIdx: number[], n: number, ctx: Ctx, scenes: readonly CScene[]): Omit<Singling, "certain">[] {
  const out: Omit<Singling, "certain">[] = [];
  const seen = new Set<string>();
  const push = (s: Omit<Singling, "certain">): void => {
    const k = `${s.index}|${s.strength}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  const u = unknownIdx.length;
  if (facet.boolean) {
    // the unknown options take "1" or "0": only how many take "1" matters for the group sizes
    const ones = groups.get("1")?.length ?? 0;
    const zeros = groups.get("0")?.length ?? 0;
    const fixed = [...groups].filter(([k]) => k !== "1" && k !== "0");
    for (let x = 0; x <= u; x++) {
      const sizes: [string, number][] = [["1", ones + x], ["0", zeros + u - x], ...fixed.map(([k, m]): [string, number] => [k, m.length])];
      if (sizes.filter(([, size]) => size > 0).length < 2) continue;
      const singles = sizes.filter(([, size]) => size === 1);
      if (singles.length !== 1) continue; // two or more single-member groups single out nobody
      const [singleKey] = singles[0] as [string, number];
      const majority = sizes.find(([, size]) => size === n - 1)?.[0] ?? null;
      if (majority !== null && facet.muteMajority?.includes(majority)) continue;
      const known = groups.get(singleKey);
      const who = known && known.length === 1 ? [known[0] as number] : unknownIdx;
      for (const index of who) push(classify(facet, singleKey, index, majority, ctx, scenes));
    }
    return out;
  }
  // open domain: unknown options may take any value, including a fresh one; only the group sizes matter
  const known = [...groups.entries()];
  const singletonGroups = known.filter(([, m]) => m.length === 1).length;
  const fresh = "\u0001fresh";
  for (let j = 0; j < n; j++) {
    let singleKey: string;
    let otherKeys: string[];
    if (unknownIdx.includes(j)) {
      // j stands alone in a fresh group; the other unknown options must merge every known singleton group
      if (singletonGroups > u - 1) continue;
      singleKey = fresh;
      otherKeys = known.map(([k]) => k);
    } else {
      const k = keyOfIndex(known, j) as string;
      if ((groups.get(k) as number[]).length !== 1) continue; // a known group of two or more never shrinks
      if (singletonGroups - 1 > u) continue;
      singleKey = k;
      otherKeys = known.filter(([kk]) => kk !== k).map(([kk]) => kk);
    }
    const strong = otherKeys.length <= 1;
    push(classify(facet, singleKey, j, strong ? (otherKeys[0] ?? fresh) : null, ctx, scenes));
  }
  return out;
}

function keyOfIndex(known: [string, number[]][], j: number): string | null {
  for (const [k, m] of known) if (m.includes(j)) return k;
  return null;
}

// ---- decision --------------------------------------------------------------------------------------------------------------

export type RejectReason = "problem" | "no_answer" | "strong_rival" | "weak_rival" | "conditional_rival" | "unknown" | "wrong_answer";

export interface DecideOptions {
  /** Minimum cost gap between the answer and any weak or conditional rival. */
  margin: number;
  weakRivals: "margin" | "forbid";
  /** The option the generator planted (test 4). */
  intended?: number;
}

export interface Decision {
  accepted: boolean;
  reason?: RejectReason;
  /** The rival (or the offending option) behind a rejection. */
  rival?: Singling;
  answer?: number;
  answerCost?: number;
  winning?: Singling;
  closestRival?: { index: number; cost: number } | null;
}

/** The four acceptance tests applied to a verification. */
export function decide(v: Verification, opts: DecideOptions): Decision {
  if (v.problems.length) return { accepted: false, reason: "problem" };
  const strong = v.singled.filter((s) => s.strength === "strong");
  const cond = v.singled.filter((s) => s.strength === "conditional");
  const strongIdx = new Set(strong.map((s) => s.index));
  let answer: number;
  if (strongIdx.size >= 2) {
    // two options singled out by strong rules: the intended one (if known) is not unique
    const preferred = opts.intended !== undefined && strongIdx.has(opts.intended) ? opts.intended : (strong[0] as Singling).index;
    const rival = strong.find((s) => s.index !== preferred) as Singling;
    return { accepted: false, reason: "strong_rival", rival, answer: preferred };
  }
  if (strongIdx.size === 1) answer = (strong[0] as Singling).index;
  else {
    const pool = opts.intended !== undefined && cond.some((s) => s.index === opts.intended) ? cond.filter((s) => s.index === opts.intended) : cond;
    if (pool.length === 0) return { accepted: false, reason: "no_answer" };
    answer = (pool.reduce((a, b) => (b.cost < a.cost ? b : a))).index;
  }

  // an answer without a strong rule stands on its conditional rule alone: weak arguments do not make it cheaper to find
  const mine = v.singled.filter((s) => s.index === answer && (strongIdx.size > 0 || s.strength === "conditional"));
  const rank = (s: Singling): number => s.cost * 10 + (s.strength === "strong" ? 0 : s.strength === "conditional" ? 1 : 2);
  const winning = mine.reduce((a, b) => (rank(b) < rank(a) ? b : a));
  const answerCost = winning.cost;
  const base: Decision = { accepted: false, answer, answerCost, winning };

  // test 3: weak and conditional rivals are remote
  let closest: { index: number; cost: number } | null = null;
  for (const s of v.singled) {
    if (s.index === answer) continue;
    if (!closest || s.cost < closest.cost) closest = { index: s.index, cost: s.cost };
  }
  base.closestRival = closest;
  for (const s of v.singled) {
    if (s.index === answer) continue;
    if (s.strength === "weak" && opts.weakRivals === "forbid") return { ...base, reason: "weak_rival", rival: s };
    if (s.cost < answerCost + opts.margin) return { ...base, reason: s.strength === "conditional" ? "conditional_rival" : "weak_rival", rival: s };
  }
  // unknown values count against the puzzle
  for (const s of v.hidden) {
    if (s.index === answer) continue;
    if (s.strength === "strong") return { ...base, reason: "unknown", rival: s };
    if (s.strength === "weak" && opts.weakRivals === "forbid") return { ...base, reason: "unknown", rival: s };
    if (s.cost < answerCost + opts.margin) return { ...base, reason: "unknown", rival: s };
  }
  // test 4: the option found is the planted one
  if (opts.intended !== undefined && opts.intended !== answer) return { ...base, reason: "wrong_answer" };
  return { ...base, accepted: true };
}

/** How many rivals (certain or hidden) a verification holds against the answer: a measure of how far a puzzle is from accepted. */
export function countRivals(v: Verification, answer: number, opts: DecideOptions): number {
  let n = 0;
  const base = v.singled.filter((s) => s.index === answer).reduce((m, s) => Math.min(m, s.cost), Infinity);
  const limit = (Number.isFinite(base) ? base : 0) + opts.margin;
  for (const s of v.singled) {
    if (s.index === answer) continue;
    if (s.strength === "strong" || (s.strength === "weak" && opts.weakRivals === "forbid") || s.cost < limit) n++;
  }
  for (const s of v.hidden) {
    if (s.index === answer) continue;
    if (s.strength === "strong" || (s.strength === "weak" && opts.weakRivals === "forbid") || s.cost < limit) n++;
  }
  return n;
}

// ---- public entry ------------------------------------------------------------------------------------------------------------

/** Verifies raw scenes: validates and canonicalises them first. */
export function verifyRaw(ctx: Ctx, scenes: readonly Scene[]): { verification: Verification; canon: CScene[] | null } {
  const problems: string[] = [];
  if (scenes.length < MIN_OPTIONS || scenes.length > MAX_OPTIONS) problems.push(`a puzzle has ${MIN_OPTIONS}-${MAX_OPTIONS} options, found ${scenes.length}`);
  scenes.forEach((s, i) => {
    for (const p of sceneProblems(ctx.ix, s)) problems.push(`option ${i}: ${p}`);
  });
  if (problems.length === 0) for (const p of puzzleProblems(ctx.ix, scenes)) problems.push(p);
  const canon: CScene[] = [];
  if (problems.length === 0) {
    for (const s of scenes) {
      const c = canonScene(ctx.ix, s);
      if (!c) problems.push("unknown glyph");
      else canon.push(c);
    }
  }
  if (problems.length > 0) return { verification: { count: scenes.length, singled: [], hidden: [], gaps: [], rulesTested: 0, verifier: VERIFIER_VERSION, problems }, canon: null };
  return { verification: verifyScenes(ctx, canon), canon };
}
