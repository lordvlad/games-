/**
 * Dictionary index: everything the engine needs to know about a dictionary, precomputed once at compile time as typed
 * arrays so that scene evaluation is cheap. Assumes the dictionary passed checks 1-3 (structure, references, logic).
 */
import { colourPairOk } from "./colour";
import type { Dictionary, FamilyId, Fill, PictogramDef, ShapeDef, SymCount, Thresholds } from "./types";
import { SWATCH } from "./types";
import { effectiveThresholds, effectiveTiers, familyPolicy, type TierCfg } from "./tiers";

export const TRUE = 1;
export const FALSE = 0;
export const UNKNOWN = -1;
export type Truth = 1 | 0 | -1;

/** Category key of a pictogram under a concept facet. */
export const KEY_OUT = "out";
export const KEY_SELF = "self";

export interface RelationIndex {
  id: string;
  world: "open" | "closed";
  subject: number;
  /** Concept indices of the objects named by facts of this relation. */
  objects: number[];
  /** Truth of (pictogram, object): pictogram index * objects.length + object slot. */
  truth: Int8Array;
}

export interface Index {
  dict: Dictionary;
  pIds: string[];
  pIdx: Map<string, number>;
  sIds: string[];
  sIdx: Map<string, number>;
  cIds: string[];
  cIdx: Map<string, number>;
  kIds: string[];
  kIdx: Map<string, number>;
  pictos: PictogramDef[];
  shapes: ShapeDef[];
  // concept graph
  parents: number[][];
  children: number[][];
  roots: number[];
  /** ancestors[k] includes k itself. */
  ancestors: number[][];
  /** depth below the roots (roots = 0). */
  depth: number[];
  /** mainK[p]: concept index of a pictogram's first declared concept (-1 if none). */
  mainK: Int32Array;
  /** memb[p * K + k]: pictogram p belongs to concept k: 1 true, 0 false (disjointness), -1 unknown. */
  memb: Int8Array;
  members: number[][];
  /** catKeys[(k + 1) * P + p]: key of pictogram p under the facet of concept k (k = -1: the virtual root); null = unknown. */
  catKeys: (string | null)[];
  relations: RelationIndex[];
  relIdx: Map<string, number>;
  /** colourOk[a * C + b]: two palette colours may be used together. */
  colourOk: Uint8Array;
  /** Pairs of glyph/colour ids that never appear together, as "a|b" with a < b. */
  excluded: Set<string>;
  tiers: TierCfg[];
  tierById: Map<string, TierCfg>;
  thr: Thresholds;
  /** Templates keyed by id. */
  templates: Map<string, number>;
  /** Pictogram indices with familiarity >= x are looked up through this sorted-by-familiarity list. */
  byFamiliarity: number[];
  /** `policy.words` is on: the word modes exist. */
  wordsOn: boolean;
  /** Rank of the first tier that may use words. */
  wordsFromRank: number;
  /** Parts of speech of the dictionary's word glyphs, sorted (empty when words are off). */
  wordPos: string[];
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Rotation order as a number; 0 means continuous. */
export function rotOrder(s: SymCount): number {
  return s === "inf" ? 0 : s;
}

export function hasAxis(s: SymCount): boolean {
  return s === "inf" || s > 0;
}

export function labelOf(dict: Dictionary, id: string, locale: string): string {
  return dict.labels[locale]?.[id] ?? dict.labels[dict.meta.default_locale]?.[id] ?? id;
}

export function colourName(dict: Dictionary, id: string, locale: string): string {
  const def = dict.colours?.[id];
  return def?.name?.[locale] ?? def?.name?.[dict.meta.default_locale] ?? labelOf(dict, id, locale);
}

export function buildIndex(dict: Dictionary): Index {
  const pictos = Object.entries(dict.pictograms ?? {});
  const shapes = Object.entries(dict.shapes ?? {});
  const colours = Object.entries(dict.colours ?? {});
  const concepts = Object.entries(dict.concepts ?? {});
  const pIds = pictos.map(([id]) => id);
  const sIds = shapes.map(([id]) => id);
  const cIds = colours.map(([id]) => id);
  const kIds = concepts.map(([id]) => id);
  const pIdx = new Map(pIds.map((id, i) => [id, i]));
  const sIdx = new Map(sIds.map((id, i) => [id, i]));
  const cIdx = new Map(cIds.map((id, i) => [id, i]));
  const kIdx = new Map(kIds.map((id, i) => [id, i]));
  const P = pIds.length;
  const K = kIds.length;

  const parents = concepts.map(([, c]) => c.parents.map((p) => kIdx.get(p) as number));
  const children: number[][] = kIds.map(() => []);
  parents.forEach((ps, k) => {
    for (const p of ps) (children[p] as number[]).push(k);
  });
  const roots = parents.flatMap((ps, k) => (ps.length === 0 ? [k] : []));

  // ancestors (inclusive) and depth, by memoised walk; the graph is acyclic (check 3).
  const ancestors: number[][] = new Array(K);
  const depth: number[] = new Array(K).fill(-1);
  const anc = (k: number): number[] => {
    const hit = ancestors[k];
    if (hit) return hit;
    const set = new Set<number>([k]);
    for (const p of parents[k] as number[]) for (const a of anc(p)) set.add(a);
    const res = [...set].sort((a, b) => a - b);
    ancestors[k] = res;
    return res;
  };
  const dep = (k: number): number => {
    if ((depth[k] as number) >= 0) return depth[k] as number;
    const ps = parents[k] as number[];
    const d = ps.length === 0 ? 0 : 1 + Math.min(...ps.map(dep));
    depth[k] = d;
    return d;
  };
  for (let k = 0; k < K; k++) {
    anc(k);
    dep(k);
  }

  // declared disjointness, symmetric
  const declared = new Uint8Array(K * K);
  concepts.forEach(([, c], a) => {
    for (const d of c.disjoint ?? []) {
      const b = kIdx.get(d) as number;
      declared[a * K + b] = 1;
      declared[b * K + a] = 1;
    }
  });
  const disjoint = (a: number, b: number): boolean => {
    for (const x of ancestors[a] as number[]) for (const y of ancestors[b] as number[]) if (declared[x * K + y]) return true;
    return false;
  };
  // Disjointness between concepts, inherited downwards (cached as a matrix).
  const dj = new Uint8Array(K * K);
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) dj[a * K + b] = disjoint(a, b) ? 1 : 0;

  const mainK = new Int32Array(P).fill(-1);
  pictos.forEach(([, p], pi) => {
    const c = p.concepts[0];
    if (c !== undefined) mainK[pi] = kIdx.get(c) as number;
  });

  // membership truth of every pictogram in every concept
  const memb = new Int8Array(P * K).fill(UNKNOWN);
  const members: number[][] = kIds.map(() => []);
  pictos.forEach(([, p], pi) => {
    const own = new Set<number>();
    for (const c of p.concepts) for (const a of ancestors[kIdx.get(c) as number] as number[]) own.add(a);
    for (let k = 0; k < K; k++) {
      if (own.has(k)) {
        memb[pi * K + k] = TRUE;
        (members[k] as number[]).push(pi);
      } else {
        let off = false;
        for (const x of own) {
          if (dj[x * K + k]) {
            off = true;
            break;
          }
        }
        if (off) memb[pi * K + k] = FALSE;
      }
    }
  });

  // category keys for the partition facets
  const catKeys: (string | null)[] = new Array((K + 1) * P);
  for (let pi = 0; pi < P; pi++) {
    for (let k = -1; k < K; k++) {
      const kids = k < 0 ? roots : (children[k] as number[]);
      const m = k < 0 ? TRUE : (memb[pi * K + k] as number);
      let key: string | null;
      if (m === FALSE) key = KEY_OUT;
      else if (m === UNKNOWN) key = null;
      else {
        const hit: string[] = [];
        let unknown = false;
        for (const c of kids) {
          const v = memb[pi * K + c] as number;
          if (v === TRUE) hit.push(kIds[c] as string);
          else if (v === UNKNOWN) unknown = true;
        }
        key = hit.length > 0 ? hit.join("+") : unknown ? null : KEY_SELF;
      }
      catKeys[(k + 1) * P + pi] = key;
    }
  }

  // relations and facts
  const relIds = Object.keys(dict.relations ?? {});
  const relIdx = new Map(relIds.map((id, i) => [id, i]));
  const relations: RelationIndex[] = relIds.map((id) => {
    const def = (dict.relations as NonNullable<Dictionary["relations"]>)[id]!;
    const objSet = new Set<number>();
    for (const [, r, o] of dict.facts ?? []) if (r === id) objSet.add(kIdx.get(o) as number);
    const objects = [...objSet].sort((a, b) => a - b);
    return { id, world: def.world ?? "open", subject: kIdx.get(def.subject) as number, objects, truth: new Int8Array(P * objects.length).fill(UNKNOWN) };
  });
  const explicit = new Map<string, boolean | "contested">();
  for (const [s, r, o, t] of dict.facts ?? []) explicit.set(`${s}|${r}|${o}`, t);
  pictos.forEach(([pid], pi) => {
    for (const rel of relations) {
      const inDomain = memb[pi * K + rel.subject] as number;
      rel.objects.forEach((o, slot) => {
        let v: Truth = UNKNOWN;
        if (inDomain === FALSE) v = FALSE;
        else {
          const ex = explicit.get(`${pid}|${rel.id}|${kIds[o]}`);
          if (ex !== undefined) v = ex === true ? TRUE : ex === false ? FALSE : UNKNOWN;
          else {
            // a true fact on a descendant makes it true; a false fact on an ancestor makes it false
            for (const oc of rel.objects) {
              if (oc === o) continue;
              const e2 = explicit.get(`${pid}|${rel.id}|${kIds[oc]}`);
              if (e2 === true && (ancestors[oc] as number[]).includes(o)) v = TRUE;
              else if (e2 === false && (ancestors[o] as number[]).includes(oc)) v = FALSE;
              if (v !== UNKNOWN) break;
            }
            if (v === UNKNOWN && rel.world === "closed" && inDomain === TRUE) v = FALSE;
          }
        }
        rel.truth[pi * rel.objects.length + slot] = v;
      });
    }
  });

  // colours usable together
  const thr = effectiveThresholds(dict);
  const C = cIds.length;
  const colourOk = new Uint8Array(C * C);
  for (let a = 0; a < C; a++) {
    for (let b = 0; b < C; b++) {
      if (a === b) colourOk[a * C + b] = 1;
      else colourOk[a * C + b] = colourPairOk((colours[a] as [string, { hex: string }])[1].hex, (colours[b] as [string, { hex: string }])[1].hex, thr.colour_distance, thr.colour_distance_cvd) ? 1 : 0;
    }
  }

  const excluded = new Set<string>();
  for (const [a, b] of dict.policy?.excluded_pairs ?? []) excluded.add(pairKey(a, b));

  const tiers = effectiveTiers(dict);
  const wordsOn = Boolean(dict.policy?.words);
  const fromTier = typeof dict.policy?.words === "object" ? (dict.policy.words.from_tier ?? "T3") : "T3";
  const wordsFromRank = tiers.find((t) => t.id === fromTier)?.rank ?? 3;
  return {
    dict,
    pIds,
    pIdx,
    sIds,
    sIdx,
    cIds,
    cIdx,
    kIds,
    kIdx,
    pictos: pictos.map(([, p]) => p),
    shapes: shapes.map(([, s]) => s),
    parents,
    children,
    roots,
    ancestors,
    depth,
    mainK,
    memb,
    members,
    catKeys,
    relations,
    relIdx,
    colourOk,
    excluded,
    tiers,
    tierById: new Map(tiers.map((t) => [t.id, t])),
    thr,
    templates: new Map(Object.entries(dict.templates ?? {}).map(([id, t]) => [id, t.slots.length])),
    byFamiliarity: pIds.map((_, i) => i).sort((a, b) => (pictos[b]?.[1].familiarity ?? 0) - (pictos[a]?.[1].familiarity ?? 0)),
    wordsOn,
    wordsFromRank,
    wordPos: wordsOn ? [...new Set(pictos.flatMap(([, p]) => (p.word ? [p.word.pos] : [])))].sort() : [],
  };
}

export function colourUsable(ix: Index, a: string, b: string): boolean {
  if (a === b) return true;
  const ia = ix.cIdx.get(a);
  const ib = ix.cIdx.get(b);
  if (ia === undefined || ib === undefined) return true;
  if (ix.excluded.has(pairKey(a, b))) return false;
  return ix.colourOk[ia * ix.cIds.length + ib] === 1;
}

/** Whether a family is enabled by policy. */
export function familyEnabled(ix: Index, family: FamilyId): boolean {
  return familyPolicy(ix.dict, family).enabled !== false;
}

export function isShapeId(ix: Index, id: string): boolean {
  return ix.sIdx.has(id);
}

export function isSwatch(id: string): boolean {
  return id === SWATCH;
}

export type { Fill };
