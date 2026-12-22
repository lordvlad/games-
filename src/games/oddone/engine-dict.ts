/**
 * The dictionary of the odd-one-out engine, built per language from the shared word dictionary (`src/dict`):
 *
 *  - pictograms: the pictures of `data/pictures.ts` (emoji with their names, dominant colour and handedness), named by the
 *    dictionary's own spelling (`shown`) when the name is a noun of the dictionary; familiarity comes from the word's tier,
 *  - concepts: the tag tree (`tagtree.ts`). A group (`g-animals`) is a super concept, a tag under it a basic one, a tag under a tag a
 *    sub concept; siblings under one parent are disjoint. A picture belongs to its table category and to the tags `tags.ts` gives
 *    its word; if those do not nest, the picture is left out and reported in `conflicts` (the tests keep that list empty),
 *  - colours and shapes: `palette.ts`.
 *
 * Pure data: no engine call except the outline measurement; `engine.ts` compiles it.
 */
import type { Lang } from "../../core/i18n";
import { dict, pictureRelations, picturesOf, tagLabel, type Dict } from "../../dict";
import type { ConceptDef, Dictionary, Fact, PictogramDef, RelationDef, ShapeDef } from "../../oddone-engine";
import { measureSymmetry } from "../../oddone-engine/outline";
import { COLOURS, SHAPES } from "./palette";

/** Familiarity by the tier of the dictionary word: 1 = ages 3-5, 2 = 6-9, 3 = 10-15, 4 = 16+. A name that is not a word of the dictionary counts as 0.85. */
export const FAMILIARITY: Record<number, number> = { 1: 0.97, 2: 0.92, 3: 0.78, 4: 0.6 };
export const FAMILIARITY_UNLISTED = 0.85;

export interface Built {
  dictionary: Dictionary;
  /** Pictures left out because their tags do not nest, with the reason. */
  conflicts: string[];
}

const kId = (d: Dict, tag: number) => `k.${d.tags[tag].name}`;

const ancestors = (d: Dict, tag: number): number[] => {
  const out: number[] = [];
  for (let at = tag; at >= 0; at = d.tags[at].parent) out.push(at);
  return out;
};

/**
 * Two dictionaries per language, because a shape is a frame around a picture in the modes with pictures (PS, PCS) and a figure of its own
 * in the others (S, CS):
 *  - `pictures` (modes P, PC, PS, PCS): pictograms, concepts, facts, colours and only the shapes that frame a picture well (a compact outline
 *    leaves the picture most of the tile; in a triangle, star, arrow or L the picture shrinks to a few pixels),
 *  - `figures` (modes S, CS): colours and all shapes, no pictures.
 */
export type DictKind = "pictures" | "figures";
export const kindOf = (mode: string): DictKind => (mode.includes("P") ? "pictures" : "figures");

export const FRAME_SHAPES = ["circle", "square", "pentagon", "hexagon", "octagon", "quad", "cross", "house"];

const cache = new Map<string, Built>();

/** The engine dictionary of a language and kind (built once). */
export function buildEngineDictionary(lang: Lang, kind: DictKind): Built {
  const key = `${lang}|${kind}`;
  let hit = cache.get(key);
  if (!hit) cache.set(key, (hit = build(lang, kind)));
  return hit;
}

function build(lang: Lang, kind: DictKind): Built {
  const d = dict(lang);
  const conflicts: string[] = [];
  const pictograms: Record<string, PictogramDef> = {};
  const labels: Record<string, string> = {};
  const used = new Set<number>();

  for (const p of kind === "pictures" ? picturesOf(d) : []) {
    // category + the tags of the word, reduced to the most specific ones
    const all = new Set<number>([p.category, ...(p.word >= 0 ? (d.tagsOf.get(p.word) ?? []) : [])]);
    const specific = [...all].filter(t => ![...all].some(o => o !== t && ancestors(d, o).includes(t)));
    if (specific.length > 1) {
      conflicts.push(`${p.id}: ${specific.map(t => d.tags[t].name).join(" vs ")}`);
      continue;
    }
    const def: PictogramDef = {
      asset: p.emoji,
      concepts: [kId(d, specific[0])],
      natural_colours: p.colours,
      recolourable: true,
      rotation_order: 1,
      mirror_axes: p.side ? 0 : 1,
      familiarity: p.word >= 0 ? (FAMILIARITY[d.tier[p.word]] ?? FAMILIARITY_UNLISTED) : FAMILIARITY_UNLISTED,
    };
    pictograms[`p.${p.id}`] = def;
    labels[`p.${p.id}`] = p.label;
    for (const t of ancestors(d, specific[0])) used.add(t);
  }

  // concepts: the used tags, their groups, and one root over the groups
  const concepts: Record<string, ConceptDef> = {};
  if (kind === "pictures") {
    concepts["k.thing"] = { level: "super", parents: [] };
    labels["k.thing"] = lang === "de" ? "Ding" : "thing";
  }
  const siblings = new Map<string, string[]>();
  for (const t of [...used].sort((a, b) => a - b)) {
    const parent = d.tags[t].parent;
    const parentId = parent >= 0 ? kId(d, parent) : "k.thing";
    const depth = ancestors(d, t).length;
    concepts[kId(d, t)] = { level: depth === 1 ? "super" : depth === 2 ? "basic" : "sub", parents: [parentId] };
    labels[kId(d, t)] = tagLabel(d, t);
    siblings.set(parentId, [...(siblings.get(parentId) ?? []), kId(d, t)]);
  }
  for (const group of siblings.values()) if (group.length > 1) for (const id of group) (concepts[id] as ConceptDef).disjoint = group.filter(o => o !== id);

  const colours: NonNullable<Dictionary["colours"]> = {};
  for (const c of COLOURS) colours[c.id] = { hex: c.hex, family: c.family, name: { [lang]: c[lang] } };

  const shapes: Record<string, ShapeDef> = {};
  for (const s of SHAPES.filter(sh => kind === "figures" || FRAME_SHAPES.includes(sh.id))) {
    const outline = s.outline.startsWith("poly:") ? s.outline : `builtin:${s.outline}`;
    const m = measureSymmetry(outline);
    if (!m) throw new Error(`unknown outline ${s.outline}`);
    shapes[`s.${s.id}`] = { outline, sides: m.sides, rotation_order: m.rotation_order, mirror_axes: m.mirror_axes };
    labels[`s.${s.id}`] = s[lang];
  }

  // relations: facts about where pictures are found; the objects are concepts of a second root, disjoint from the things
  const relations: Record<string, RelationDef> = {};
  const facts: Fact[] = [];
  for (const r of kind === "pictures" ? pictureRelations() : []) {
    relations[r.id] = { subject: "k.thing", object: `k.${r.id}`, world: "closed" };
    labels[r.id] = r.label[lang];
    concepts[`k.${r.id}`] = { level: "basic", parents: [], disjoint: ["k.thing"] };
    (concepts["k.thing"] as ConceptDef).disjoint = [...((concepts["k.thing"] as ConceptDef).disjoint ?? []), `k.${r.id}`];
    labels[`k.${r.id}`] = r.label[lang];
    for (const o of r.objects) {
      const oid = `k.${r.id}.${o.id}`;
      concepts[oid] = { level: "sub", parents: [`k.${r.id}`] };
      labels[oid] = o.label[lang];
      for (const [pid, truth] of o.facts) if (pictograms[`p.${pid}`]) facts.push([`p.${pid}`, r.id, oid, truth]);
    }
  }

  const dictionary: Dictionary = {
    meta: { id: `brain-train-oddone-${lang}-${kind}`, version: "1.0.0", schema_version: "1", locales: [lang], default_locale: lang },
    colours,
    shapes,
    labels: { [lang]: labels },
    policy: {
      // the youngest tier only draws what a three-year-old names: words of dictionary tier 1 (familiarity 0.97), not those of tier 2 (0.92)
      tiers: { T1: { min_familiarity: 0.95 } },
      // colour and shape pools are small by nature: one colour or shape is in a large share of the puzzles of the modes that have only those
      // (S, CS), which the default limit of 25 % was written for pictograms; P and PC stay far below it (a test keeps them under 25 %)
      thresholds: { reuse: 0.8 },
      // a plain turn as the rule (all turned alike, one turned otherwise) is the turn family's job from T6 on; emoji turned in 45 degree steps are no puzzle for the younger tiers
      banned_rules: [
        { family: "single_attribute", facet: "attr:turn" },
        { family: "single_attribute", facet: "frame:turn" },
      ],
    },
  };
  if (kind === "pictures") {
    dictionary.pictograms = pictograms;
    dictionary.concepts = concepts;
  }
  if (facts.length > 0) {
    dictionary.relations = relations;
    dictionary.facts = facts;
  }
  return { dictionary, conflicts };
}
