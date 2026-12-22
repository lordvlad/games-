/**
 * A second, separately written checker for the engine's acceptance tests. It reads the raw dictionary JSON and plain scenes and
 * shares NO code with `src/oddone-engine` (only the JSON types). It re-derives the facets it needs from scratch, groups the
 * options by facet value and reports every option that is singled out by a STRONG single-facet argument.
 *
 * It covers attributes (colour, shape, size, fill, turn), counts (also per colour), side totals and parities, symmetry,
 * concept partitions (also of a leaf concept, where an option that mixes members and non-members is a value of its own), relation
 * facts, identical pictures and figures up to turn/mirror, and the within-option matches (inner and outer colour or shape, natural
 * colour, dots against sides). It does not model split regions (that would repeat the outline geometry); `hasSplit` tells the
 * caller, which then only demands that this checker finds no strong option other than the answer.
 */
import type { Dictionary, Scene } from "../src/oddone-engine/types";

type Key = string | null;

const NEGATIVE = new Set(["out", "na", "none", "0"]);

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export class Brute {
  private readonly parents = new Map<string, string[]>();
  private readonly disjoint = new Map<string, Set<string>>();
  private readonly closureCache = new Map<string, Set<string>>();
  private readonly explicit = new Map<string, boolean | "contested">();
  /** The dictionary has word glyphs: the checker then also reads the part of speech and the "some word belongs to" guards. */
  private readonly hasWords: boolean;

  constructor(private readonly dict: Dictionary) {
    this.hasWords = Object.values(dict.pictograms ?? {}).some((p) => p.word !== undefined);
    for (const [id, c] of Object.entries(dict.concepts ?? {})) {
      this.parents.set(id, c.parents);
      for (const d of c.disjoint ?? []) {
        if (!this.disjoint.has(id)) this.disjoint.set(id, new Set());
        if (!this.disjoint.has(d)) this.disjoint.set(d, new Set());
        this.disjoint.get(id)!.add(d);
        this.disjoint.get(d)!.add(id);
      }
    }
    for (const [s, r, o, t] of dict.facts ?? []) this.explicit.set(`${s}|${r}|${o}`, t);
  }

  private up(c: string): Set<string> {
    const hit = this.closureCache.get(c);
    if (hit) return hit;
    const out = new Set<string>([c]);
    for (const p of this.parents.get(c) ?? []) for (const a of this.up(p)) out.add(a);
    this.closureCache.set(c, out);
    return out;
  }

  private own(pid: string): Set<string> {
    const out = new Set<string>();
    for (const c of this.dict.pictograms![pid]!.concepts) for (const a of this.up(c)) out.add(a);
    return out;
  }

  /** true / false / null (unknown) */
  belongs(pid: string, concept: string): boolean | null {
    const own = this.own(pid);
    if (own.has(concept)) return true;
    for (const y of this.up(concept)) for (const x of own) if (this.disjoint.get(x)?.has(y)) return false;
    return null;
  }

  private children(concept: string | null): string[] {
    return Object.entries(this.dict.concepts ?? {})
      .filter(([, c]) => (concept === null ? c.parents.length === 0 : c.parents.includes(concept)))
      .map(([id]) => id);
  }

  /** Key of a pictogram under the partition facet of a concept (null = the virtual root). */
  partitionKey(pid: string, concept: string | null): Key {
    if (concept !== null) {
      const m = this.belongs(pid, concept);
      if (m === false) return "out";
      if (m === null) return null;
    }
    const hit: string[] = [];
    let unknown = false;
    for (const c of this.children(concept)) {
      const b = this.belongs(pid, c);
      if (b === true) hit.push(c);
      else if (b === null) unknown = true;
    }
    if (hit.length > 0) return hit.join("+");
    return unknown ? null : "self";
  }

  /** true / false / null for a fact (pictogram, relation, object). */
  fact(pid: string, relation: string, object: string): boolean | null {
    const rel = this.dict.relations![relation]!;
    const inDomain = this.belongs(pid, rel.subject);
    if (inDomain === false) return false;
    const ex = this.explicit.get(`${pid}|${relation}|${object}`);
    if (ex !== undefined) return ex === "contested" ? null : ex;
    for (const [key, t] of this.explicit) {
      const [s, r, o] = key.split("|") as [string, string, string];
      if (s !== pid || r !== relation || t === "contested") continue;
      if (t === true && this.up(o).has(object)) return true;
      if (t === false && this.up(object).has(o)) return false;
    }
    if (rel.world === "closed" && inDomain === true) return false;
    return null;
  }

  private symmetry(glyph: string, fill: string): { order: number; axis: boolean } {
    if (glyph === "swatch") return { order: fill === "striped" ? 2 : 4, axis: true };
    const g = this.dict.pictograms?.[glyph] ?? this.dict.shapes![glyph]!;
    let order = g.rotation_order === "inf" ? 0 : g.rotation_order;
    if (fill === "striped") order = order === 0 ? 2 : gcd(order, 2);
    return { order, axis: g.mirror_axes === "inf" || g.mirror_axes > 0 };
  }

  /** Visible attributes of one element, reduced by the glyph's symmetry. */
  private element(e: NonNullable<Scene["elements"]>[number]) {
    const fill = e.fill ?? "solid";
    const sym = this.symmetry(e.glyph, fill);
    let turn = ((e.turn ?? 0) % 360 + 360) % 360;
    if (sym.order === 0) turn = 0;
    else {
      const p = 360 / sym.order;
      turn = Math.round((turn - Math.floor(turn / p + 1e-9) * p) * 1e6) / 1e6;
      if (p - turn < 1e-6) turn = 0;
    }
    const pic = this.dict.pictograms?.[e.glyph];
    let colour = e.colour ?? null;
    if (pic && colour !== null && pic.natural_colours.length === 1 && pic.natural_colours[0] === colour) colour = null;
    const shown = colour ?? (pic && pic.natural_colours.length > 0 ? pic.natural_colours.join("+") : "none");
    return { glyph: e.glyph, pic: pic !== undefined, shape: this.dict.shapes?.[e.glyph] !== undefined, colour, shown, fill, size: e.size ?? "medium", turn, mirror: (e.mirror ?? false) && !sym.axis, axis: sym.axis, order: sym.order };
  }

  /** All facets of a scene as key strings. */
  facets(scene: Scene): Map<string, Key> {
    const out = new Map<string, Key>();
    const els = scene.elements.map((e) => this.element(e));
    const nested = scene.arrangement === "nested";
    const content = nested ? els.slice(1) : els;
    const frame = nested ? els[0] : undefined;
    const uni = (xs: string[]): string => (xs.length === 0 ? "none" : new Set(xs).size === 1 ? (xs[0] as string) : `mixed:${[...new Set(xs)].sort().join("+")}`);
    const attrs = (prefix: string, part: typeof els) => {
      out.set(`${prefix}:colour`, uni(part.map((e) => e.shown)));
      out.set(`${prefix}:shape`, uni(part.filter((e) => e.shape).map((e) => e.glyph)));
      out.set(`${prefix}:size`, uni(part.map((e) => e.size)));
      out.set(`${prefix}:fill`, uni(part.map((e) => e.fill)));
      out.set(`${prefix}:turn`, uni(part.map((e) => String(e.turn))));
    };
    attrs("attr", content);
    if (frame) attrs("frame", [frame]);
    else for (const a of ["colour", "shape", "size", "fill", "turn"]) out.set(`frame:${a}`, "na");
    out.set("count", String(content.length));
    for (const c of Object.keys(this.dict.colours ?? {})) out.set(`count:${c}`, String(content.filter((e) => e.shown === c).length));
    const shapes = els.filter((e) => e.shape);
    const sides = shapes.reduce((a, e) => a + this.dict.shapes![e.glyph]!.sides, 0);
    out.set("sides", shapes.length ? String(sides) : "na");
    out.set("sides:parity", shapes.length ? (sides % 2 === 0 ? "even" : "odd") : "na");
    out.set("count:parity", content.length % 2 === 0 ? "even" : "odd");
    out.set("sym:axis", els.every((e) => e.axis) ? "1" : "0");
    out.set("sym:rotation", els.every((e) => e.order !== 1) ? "1" : "0");
    out.set("identity", JSON.stringify(scene.arrangement === "row" || scene.arrangement === "scatter" || scene.arrangement === "grid" || scene.arrangement === "ring" ? els.map((e) => JSON.stringify(e)).sort() : els));
    out.set("figure", [...new Set(els.map((e) => e.glyph))].sort().join(";"));
    const chiral = els.filter((e) => !e.axis);
    out.set("hand", chiral.length === 0 ? "na" : uni(chiral.map((e) => (e.mirror ? "mirrored" : "plain"))));
    out.set("count:overlaps", String(scene.arrangement === "overlap" ? (scene.pairs ?? []).length : 0));
    out.set("count:links", String(scene.arrangement === "linked" ? (scene.pairs ?? []).length : 0));
    // within-option matches (nested scenes: the first element is the frame, the others sit inside it)
    const raw = scene.elements;
    const isShape = (glyph: string): boolean => this.dict.shapes?.[glyph] !== undefined;
    if (nested && raw.length >= 2) {
      const outer = raw[0] as NonNullable<Scene["elements"]>[number];
      const inner = raw.slice(1);
      out.set("match:colour", outer.colour === undefined || inner.some((e) => e.colour === undefined) ? "na" : inner.every((e) => e.colour === outer.colour) ? "1" : "0");
      const innerShapes = inner.filter((e) => isShape(e.glyph));
      out.set("match:shape", !isShape(outer.glyph) || innerShapes.length === 0 ? "na" : innerShapes.every((e) => e.glyph === outer.glyph) ? "1" : "0");
      out.set("match:count-sides", !isShape(outer.glyph) ? "na" : inner.length === this.dict.shapes![outer.glyph]!.sides ? "1" : "0");
    } else for (const f of ["match:colour", "match:shape", "match:count-sides"]) out.set(f, "na");
    const pictures = raw.filter((e) => this.dict.pictograms?.[e.glyph] !== undefined && this.dict.pictograms[e.glyph]!.word === undefined);
    out.set("match:natural", pictures.length === 0 ? "na" : pictures.every((e) => e.colour === undefined || this.dict.pictograms![e.glyph]!.natural_colours.includes(e.colour)) ? "1" : "0");
    // knowledge
    const pics = els.filter((e) => e.pic);
    const concepts = [null, ...Object.keys(this.dict.concepts ?? {})];
    for (const c of concepts) {
      let key: Key;
      if (pics.length === 0) key = "na";
      else {
        const ks = pics.map((p) => this.partitionKey(p.glyph, c));
        key = ks.some((k) => k === null) ? null : uni(ks as string[]);
      }
      out.set(`cat:${c ?? "^"}`, key);
    }
    for (const [rid, rel] of Object.entries(this.dict.relations ?? {})) {
      const objects = new Set<string>();
      for (const [, r, o] of this.dict.facts ?? []) if (r === rid) objects.add(o);
      void rel;
      for (const o of objects) {
        let key: Key;
        if (pics.length === 0) key = "na";
        else {
          const vs = pics.map((p) => this.fact(p.glyph, rid, o));
          key = vs.some((v) => v === false) ? "0" : vs.some((v) => v === null) ? null : "1";
        }
        out.set(`rel:${rid}:${o}`, key);
      }
    }
    // words: the part of speech (a locked facet: the generator keeps it constant) and, for every concept, "some word of the option belongs to it"
    if (this.hasWords) {
      const words = pics.filter((p) => this.dict.pictograms![p.glyph]!.word !== undefined);
      out.set("word:pos", words.length === 0 ? "na" : uni(words.map((w) => this.dict.pictograms![w.glyph]!.word!.pos)));
      for (const c of Object.keys(this.dict.concepts ?? {})) {
        const bs = words.map((w) => this.belongs(w.glyph, c));
        out.set(`has:${c}`, words.length === 0 ? "na" : bs.some((b) => b === true) ? "1" : bs.every((b) => b === false) ? "0" : null);
      }
    }
    return out;
  }

  /** Whether a scene cuts a shape into regions, which this checker cannot evaluate. */
  static hasSplit(scenes: readonly Scene[]): boolean {
    return scenes.some((s) => s.arrangement === "split");
  }

  /** Options singled out by a strong rule (the other n - 1 share one positive value), and by which facets. */
  strong(scenes: readonly Scene[]): Map<number, string[]> {
    const all = scenes.map((s) => this.facets(s));
    const result = new Map<number, string[]>();
    const n = scenes.length;
    for (const facet of all[0]!.keys()) {
      const keys = all.map((f) => f.get(facet) ?? null);
      if (keys.some((k) => k === null)) continue;
      const groups = new Map<string, number[]>();
      keys.forEach((k, i) => groups.set(k as string, [...(groups.get(k as string) ?? []), i]));
      const majority = [...groups].find(([, m]) => m.length === n - 1);
      const single = [...groups].find(([, m]) => m.length === 1);
      if (!majority || !single || NEGATIVE.has(majority[0])) continue;
      const idx = single[1][0] as number;
      result.set(idx, [...(result.get(idx) ?? []), facet]);
    }
    return result;
  }
}
