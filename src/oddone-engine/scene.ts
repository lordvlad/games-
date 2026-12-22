/**
 * Scene model: canonical form, symmetry reduction and legality checks.
 *
 * A scene is canonicalised before anything compares it: turns and mirror flags are reduced by the glyph's symmetry (a square
 * turned 90 degrees IS the same square), a pictogram recoloured to its only natural colour is just the pictogram, and the
 * elements of unordered arrangements are sorted. Two scenes that look the same therefore have the same `key`.
 */
import type { Arrangement, Element, Fill, Scene, Size, SplitSpec } from "./types";
import { BUILTIN_ARRANGEMENTS, MAX_ELEMENTS, MAX_WORD_UNITS, SWATCH } from "./types";
import { hasAxis, rotOrder, type Index } from "./index-dict";

export type GlyphKind = "pictogram" | "shape" | "swatch";

export interface CElement {
  glyph: string;
  kind: GlyphKind;
  /** Index into the dictionary's pictograms or shapes; -1 for the swatch. */
  gi: number;
  colour: string | null;
  fill: Fill;
  size: Size;
  turn: number;
  mirror: boolean;
  slot: number;
  /** A word glyph (text), see `PictogramDef.word`. Words are of kind "pictogram": knowledge facets read them like pictures. */
  word: boolean;
}

export interface CScene {
  arrangement: Arrangement;
  els: CElement[];
  pairs: [number, number][];
  split: SplitSpec | null;
  /** Canonical signature: equal keys mean the same picture. */
  key: string;
  /** Global pictogram indices of the pictogram elements, in element order (what the knowledge facets read). */
  pics: number[];
  /** Facet values by facet slot (undefined: not computed yet; null: unknown). */
  memo: (string | null | undefined)[];
}

const ORDERED = new Set<string>(["single", "nested", "overlap", "linked", "split"]);

export function isOrdered(arrangement: string): boolean {
  return ORDERED.has(arrangement);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Rotation order of a glyph as drawn: 0 = continuous. Stripes have order 2, which limits a striped glyph's symmetry. */
export function effectiveOrder(ix: Index, kind: GlyphKind, gi: number, fill: Fill): number {
  const base = kind === "swatch" ? 4 : rotOrder(kind === "pictogram" ? ix.pictos[gi].rotation_order : ix.shapes[gi].rotation_order);
  if (fill !== "striped") return base;
  return base === 0 ? 2 : gcd(base, 2);
}

export function glyphHasAxis(ix: Index, kind: GlyphKind, gi: number): boolean {
  if (kind === "swatch") return true;
  return hasAxis(kind === "pictogram" ? ix.pictos[gi].mirror_axes : ix.shapes[gi].mirror_axes);
}

export function glyphKind(ix: Index, glyph: string): { kind: GlyphKind; gi: number } | null {
  if (glyph === SWATCH) return { kind: "swatch", gi: -1 };
  const p = ix.pIdx.get(glyph);
  if (p !== undefined) return { kind: "pictogram", gi: p };
  const s = ix.sIdx.get(glyph);
  if (s !== undefined) return { kind: "shape", gi: s };
  return null;
}

/** Sides of a shape glyph (0 for others). */
export function sidesOf(ix: Index, el: CElement): number {
  return el.kind === "shape" ? ix.shapes[el.gi].sides : 0;
}

function reduceTurn(turn: number, order: number): number {
  let t = ((turn % 360) + 360) % 360;
  if (order === 0) return 0;
  const period = 360 / order;
  t = t - Math.floor(t / period + 1e-9) * period;
  t = Math.round(t * 1e6) / 1e6;
  return t < 1e-6 || period - t < 1e-6 ? 0 : t;
}

function token(e: CElement): string {
  return `${e.glyph}|${e.colour ?? ""}|${e.fill}|${e.size}|${e.turn}|${e.mirror ? 1 : 0}`;
}

/** Canonical element, or null when the glyph is unknown. */
export function canonElement(ix: Index, el: Element, index: number): CElement | null {
  const g = glyphKind(ix, el.glyph);
  if (!g) return null;
  const fill: Fill = el.fill ?? "solid";
  let colour = el.colour ?? null;
  if (g.kind === "pictogram") {
    const def = ix.pictos[g.gi];
    if (colour !== null && def.natural_colours.length === 1 && def.natural_colours[0] === colour) colour = null;
  }
  const order = effectiveOrder(ix, g.kind, g.gi, fill);
  return {
    glyph: el.glyph,
    kind: g.kind,
    gi: g.gi,
    colour,
    fill,
    size: el.size ?? "medium",
    turn: reduceTurn(el.turn ?? 0, order),
    mirror: (el.mirror ?? false) && !glyphHasAxis(ix, g.kind, g.gi),
    slot: el.slot ?? index,
    word: g.kind === "pictogram" && ix.pictos[g.gi].word !== undefined,
  };
}

/** Canonicalises a scene; null when an element names an unknown glyph. */
export function canonScene(ix: Index, scene: Scene): CScene | null {
  let els: CElement[] = [];
  for (let i = 0; i < scene.elements.length; i++) {
    const c = canonElement(ix, scene.elements[i] as Element, i);
    if (!c) return null;
    els.push(c);
  }
  let pairs = (scene.pairs ?? []).map(([a, b]) => (a < b ? [a, b] : [b, a]) as [number, number]);
  if (isOrdered(scene.arrangement)) {
    if (scene.arrangement === "nested" && els.length > 2) {
      const [outer, ...rest] = els;
      rest.sort((a, b) => (token(a) < token(b) ? -1 : 1));
      els = [outer as CElement, ...rest];
    }
  } else {
    els.sort((a, b) => {
      const ta = token(a);
      const tb = token(b);
      return ta < tb ? -1 : ta > tb ? 1 : 0;
    });
    pairs = [];
  }
  els.forEach((e, i) => (e.slot = i));
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const split = scene.split ?? null;
  const key = `${scene.arrangement}#${els.map(token).join(";")}${pairs.length ? `#${pairs.map((p) => p.join("-")).join(",")}` : ""}${split ? `#${split.cut}@${split.shaded}` : ""}`;
  return { arrangement: scene.arrangement, els, pairs, split, key, pics: els.filter((e) => e.kind === "pictogram").map((e) => e.gi), memo: [] };
}

/** The scene as plain JSON, minimal: defaults are omitted. */
export function sceneToJson(s: CScene): Scene {
  const elements: Element[] = s.els.map((e) => {
    const out: Element = { glyph: e.glyph };
    if (e.colour !== null) out.colour = e.colour;
    if (e.fill !== "solid") out.fill = e.fill;
    if (e.size !== "medium") out.size = e.size;
    if (e.turn !== 0) out.turn = e.turn;
    if (e.mirror) out.mirror = true;
    if (s.els.length > 1) out.slot = e.slot;
    return out;
  });
  const out: Scene = { arrangement: s.arrangement, elements };
  if (s.pairs.length) out.pairs = s.pairs.map((p) => [p[0], p[1]]);
  if (s.split) out.split = { cut: s.split.cut, shaded: s.split.shaded };
  return out;
}

/** The colour an element shows: its explicit colour, else its artwork's natural colours (joined), else null (neutral ink). */
export function visibleColour(ix: Index, e: CElement): string | null {
  if (e.colour !== null) return e.colour;
  if (e.kind === "pictogram") {
    const nat = ix.pictos[e.gi].natural_colours;
    if (nat.length > 0) return nat.join("+");
  }
  return null;
}

/** Elements shown, for clutter and tier limits: a split scene counts its shape and its shaded region. */
export function elementCount(s: CScene): number {
  return s.arrangement === "split" ? 2 : s.els.length;
}

/** Number of content units: elements without the frame of a nested scene. */
export function contentCount(s: CScene): number {
  return s.arrangement === "nested" ? s.els.length - 1 : s.els.length;
}

/** The smallest meaningful detail must be at least 4% of the option's width. */
export const MIN_DETAIL = 0.04;

/** Share of an element's extent taken by its smallest meaningful detail. */
const DETAIL_SHARE: Record<GlyphKind | "word", number> = { swatch: 1, shape: 0.2, pictogram: 0.15, word: 0.35 };

/** Whether an element drawn with the given extent keeps its smallest detail legible (a word's extent is its line height, see `wordExtent`). */
export function detailLegible(kind: GlyphKind | "word", extent: number): boolean {
  return extent * DETAIL_SHARE[kind] >= MIN_DETAIL - 1e-9;
}

const SIZE_FACTOR: Record<Size, number> = { small: 0.6, medium: 0.8, large: 1 };

/** Share of the option's width one element occupies. */
export function elementExtent(arrangement: string, units: number, size: Size): number {
  const cell = units <= 1 ? 1 : 1 / Math.ceil(Math.sqrt(units));
  return cell * SIZE_FACTOR[size];
}

/** Share of the option's height one word occupies: words are set as lines of text, one below the other. */
export function wordExtent(units: number, size: Size): number {
  return SIZE_FACTOR[size] / Math.max(1, units);
}

/** Whether a glyph id names a word glyph. */
export function glyphIsWord(ix: Index, glyph: string): boolean {
  const p = ix.pIdx.get(glyph);
  return p !== undefined && ix.pictos[p].word !== undefined;
}

/**
 * Problems of a set of options as one puzzle: words all of one part of speech (a locked facet: it is the generator's job to keep it
 * constant, and a puzzle that varies it would hold an extra argument the verifier does not weigh), and words or pictures, not both.
 */
export function puzzleProblems(ix: Index, scenes: readonly Scene[]): string[] {
  const pos = new Set<string>();
  let words = 0;
  let others = 0;
  for (const s of scenes) {
    for (const el of s.elements) {
      const p = ix.pIdx.get(el.glyph);
      const word = p === undefined ? undefined : ix.pictos[p].word;
      if (word) {
        words++;
        pos.add(word.pos);
      } else others++;
    }
  }
  const out: string[] = [];
  if (words > 0 && others > 0) out.push("the options mix words with pictures or shapes");
  if (pos.size > 1) out.push(`the words of a puzzle must share one part of speech, found ${[...pos].sort().join(", ")}`);
  return out;
}

/** Problems that make a raw scene unusable (illegal structure, unknown ids, a pictogram that cannot be recoloured ...). */
export function sceneProblems(ix: Index, scene: Scene): string[] {
  const out: string[] = [];
  const n = scene.elements.length;
  if (n < 1 || n > MAX_ELEMENTS) out.push(`a scene has 1-${MAX_ELEMENTS} elements, found ${n}`);
  const builtin = (BUILTIN_ARRANGEMENTS as readonly string[]).includes(scene.arrangement);
  if (!builtin && !ix.templates.has(scene.arrangement)) out.push(`unknown arrangement ${scene.arrangement}`);
  if (scene.arrangement === "single" && n !== 1) out.push("single needs exactly 1 element");
  if (scene.arrangement === "grid" && n > 9) out.push("grid holds at most 3 x 3 elements");
  if (scene.arrangement === "nested" && n < 2) out.push("nested needs a container and something inside");
  if (scene.arrangement === "ring" && n < 3) out.push("ring needs at least 3 elements");
  if (ix.templates.has(scene.arrangement) && ix.templates.get(scene.arrangement) !== n) out.push(`template ${scene.arrangement} has ${ix.templates.get(scene.arrangement)} slots, found ${n} elements`);
  const slots = new Set<number>();
  scene.elements.forEach((el, i) => {
    const g = glyphKind(ix, el.glyph);
    if (!g) {
      out.push(`element ${i}: unknown glyph ${el.glyph}`);
      return;
    }
    if (el.colour !== undefined && !ix.cIdx.has(el.colour)) out.push(`element ${i}: unknown colour ${el.colour}`);
    if (g.kind === "pictogram") {
      const def = ix.pictos[g.gi];
      if (el.colour !== undefined && !def.recolourable && !canonIsNatural(ix, el, g.gi)) out.push(`element ${i}: ${el.glyph} cannot be recoloured`);
      if (el.fill !== undefined && el.fill !== "solid") out.push(`element ${i}: pictograms are always solid`);
    }
    const slot = el.slot ?? i;
    if (slots.has(slot)) out.push(`element ${i}: slot ${slot} is used twice`);
    slots.add(slot);
  });
  if (scene.arrangement === "split") {
    const first = scene.elements[0];
    if (n !== 1 || !first || !ix.sIdx.has(first.glyph)) out.push("split needs exactly one shape");
    if (!scene.split) out.push("split needs a split spec");
  }
  for (const [a, b] of scene.pairs ?? []) if (a === b || a < 0 || b < 0 || a >= n || b >= n) out.push(`pair ${a}-${b} is out of range`);
  if (scene.arrangement === "split" || scene.arrangement === "nested") {
    if (scene.elements.some((el) => glyphIsWord(ix, el.glyph))) out.push(`words cannot be ${scene.arrangement === "nested" ? "framed" : "split"}`);
  } else {
    const words = scene.elements.filter((el) => glyphIsWord(ix, el.glyph)).length;
    if (words > 0 && words < n) out.push("an option shows words or pictures, not both");
    if (words > 0 && scene.arrangement !== "single" && scene.arrangement !== "row") out.push("words are set in lines: arrangement single or row");
    if (words > MAX_WORD_UNITS) out.push(`an option shows at most ${MAX_WORD_UNITS} words, found ${words}`);
  }
  return out;
}

function canonIsNatural(ix: Index, el: Element, gi: number): boolean {
  const def = ix.pictos[gi];
  return def.natural_colours.length === 1 && def.natural_colours[0] === el.colour;
}

/** Colours a scene shows: explicit colours and the natural colours of pictograms drawn in their own artwork. */
export function coloursUsed(ix: Index, s: CScene): Set<string> {
  const out = new Set<string>();
  for (const e of s.els) {
    if (e.colour !== null) out.add(e.colour);
    else if (e.kind === "pictogram") for (const c of ix.pictos[e.gi].natural_colours) out.add(c);
  }
  return out;
}
