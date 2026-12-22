/**
 * Distances between glyphs, concepts and colours, all normalised to 0..1. They feed the subtlety part (S) of the difficulty
 * score: the closer the odd value is to the shared one, the harder the puzzle.
 */
import { ciede2000, hexToRgb, rgbToLab } from "./colour";
import type { Index } from "./index-dict";
import type { CElement, CScene } from "./scene";

/** CIEDE2000 distance at which two colours count as completely different. */
const COLOUR_FAR = 50;

export function colourDistance01(ix: Index, a: string | null, b: string | null): number {
  if (a === b) return 0;
  const ha = a === null ? null : ix.dict.colours?.[a]?.hex;
  const hb = b === null ? null : ix.dict.colours?.[b]?.hex;
  if (!ha || !hb) return 1;
  return Math.min(1, ciede2000(rgbToLab(hexToRgb(ha)), rgbToLab(hexToRgb(hb))) / COLOUR_FAR);
}

/**
 * Distance between two concepts: how far up the tree their closest common ancestor lies compared with the shallower concept.
 * Siblings are close, concepts that only meet at the root (food and vehicle) are as far apart as concepts can be.
 */
export function conceptDistance(ix: Index, a: number, b: number): number {
  if (a === b) return 0;
  let cache = distanceCache.get(ix);
  if (!cache) {
    cache = new Map();
    distanceCache.set(ix, cache);
  }
  const key = a * ix.kIds.length + b;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const d = conceptDistanceUncached(ix, a, b);
  cache.set(key, d);
  return d;
}

const distanceCache = new WeakMap<Index, Map<number, number>>();

function conceptDistanceUncached(ix: Index, a: number, b: number): number {
  const ancB = new Set(ix.ancestors[b] as number[]);
  let lca = -1;
  for (const x of ix.ancestors[a] as number[]) if (ancB.has(x) && (ix.depth[x] as number) > lca) lca = ix.depth[x] as number;
  const shallow = Math.min(ix.depth[a] as number, ix.depth[b] as number);
  if (lca < 0 || shallow <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - lca / shallow));
}

/** Most specific concept of a pictogram (the first declared). */
export function mainConcept(ix: Index, pictogram: number): number {
  return ix.mainK[pictogram] ?? -1;
}

export function glyphDistance(ix: Index, a: CElement, b: CElement): number {
  if (a.glyph === b.glyph) return 0;
  if (a.kind !== b.kind) return 1;
  if (a.kind === "pictogram") {
    const ca = mainConcept(ix, a.gi);
    const cb = mainConcept(ix, b.gi);
    return ca < 0 || cb < 0 ? 1 : Math.max(0.1, conceptDistance(ix, ca, cb));
  }
  if (a.kind === "shape") {
    const sa = ix.shapes[a.gi].sides;
    const sb = ix.shapes[b.gi].sides;
    return Math.min(1, 0.3 + Math.abs(sa - sb) / 10);
  }
  return 0;
}

/**
 * How different two whole figures look, element by element: a different glyph or colour is a large difference, any further
 * differing attribute (fill, size, turn, mirror) adds a little.
 */
export function figureDistance(ix: Index, a: CScene, b: CScene): number {
  if (a.key === b.key) return 0;
  if (a.els.length !== b.els.length) return 1;
  let sum = 0;
  for (let i = 0; i < a.els.length; i++) {
    const x = a.els[i] as CElement;
    const y = b.els[i] as CElement;
    let d = Math.max(glyphDistance(ix, x, y), x.colour === y.colour ? 0 : colourDistance01(ix, x.colour, y.colour));
    if (x.fill !== y.fill) d += 0.15;
    if (x.size !== y.size) d += 0.15;
    if (x.turn !== y.turn) d += 0.15;
    if (x.mirror !== y.mirror) d += 0.15;
    sum += Math.min(1, d);
  }
  return sum / a.els.length;
}

/** Mean of `f(odd, other)` over the others. */
export function meanOver(others: readonly CScene[], odd: CScene, f: (odd: CScene, other: CScene) => number): number {
  if (others.length === 0) return 1;
  let sum = 0;
  for (const o of others) sum += f(odd, o);
  return sum / others.length;
}

export function ordinalDistance(order: readonly string[], a: string, b: string): number {
  const ia = order.indexOf(a);
  const ib = order.indexOf(b);
  if (ia < 0 || ib < 0) return 1;
  return Math.abs(ia - ib) / Math.max(1, order.length - 1);
}

/** Distance between two glyphs given by id (pictograms by concept, shapes by side count, swatches 0). */
export function glyphIdDistance(ix: Index, a: string, b: string): number {
  if (a === b) return 0;
  const pa = ix.pIdx.get(a);
  const pb = ix.pIdx.get(b);
  if (pa !== undefined && pb !== undefined) {
    const ca = mainConcept(ix, pa);
    const cb = mainConcept(ix, pb);
    return ca < 0 || cb < 0 ? 1 : Math.max(0.1, conceptDistance(ix, ca, cb));
  }
  const sa = ix.sIdx.get(a);
  const sb = ix.sIdx.get(b);
  if (sa !== undefined && sb !== undefined) return Math.min(1, 0.3 + Math.abs(ix.shapes[sa].sides - ix.shapes[sb].sides) / 10);
  return pa === undefined && pb === undefined && sa === undefined && sb === undefined ? 0 : 1;
}
