import { LINKS, POS, type Dict, type Pos } from "./types";

/** How a word is written on screen: German nouns carry a capital, everything else is lower case. */
export function shown(d: Dict, id: number): string {
  const w = d.text[id];
  return d.lang === "de" && POS[d.pos[id]] === "n" ? w[0].toUpperCase() + w.slice(1) : w;
}

export const posOf = (d: Dict, id: number): Pos => POS[d.pos[id]];

export interface Filter {
  pos?: Pos[];
  /** Inclusive tier window. */
  tier?: [number, number];
  /** Inclusive length window. */
  len?: [number, number];
  /** Every letter must match, e.g. the word search alphabet. */
  letters?: RegExp;
}

/** Ids of all words passing the filter. */
export function words(d: Dict, f: Filter = {}): number[] {
  const out: number[] = [];
  for (let id = 0; id < d.size; id++) {
    const w = d.text[id];
    if (f.pos && !f.pos.includes(POS[d.pos[id]])) continue;
    if (f.tier && (d.tier[id] < f.tier[0] || d.tier[id] > f.tier[1])) continue;
    if (f.len && (w.length < f.len[0] || w.length > f.len[1])) continue;
    if (f.letters && !f.letters.test(w)) continue;
    out.push(id);
  }
  return out;
}

// ---- antonyms ----

/** Difficulty of a pair: the harder of its two words. */
export const antonymTier = (d: Dict, id: number) => Math.max(d.tier[id], d.tier[d.antonym.get(id) ?? id]);

/** Words that must never share a question with `id`: itself, its opposite and everything in its kin clusters. */
export function excluded(d: Dict, id: number): Set<number> {
  const s = new Set<number>([id]);
  const o = d.antonym.get(id);
  if (o !== undefined) s.add(o);
  for (const g of d.kinOf.get(id) ?? []) for (const k of d.kin[g]) s.add(k);
  return s;
}

// ---- tags ----

/** Every word under a tag, descendants included. */
export function membersDeep(d: Dict, tag: number): number[] {
  const out = new Set<number>();
  d.tags.forEach((t, i) => {
    let at = i;
    while (at >= 0 && at !== tag) at = d.tags[at].parent;
    if (at === tag) for (const id of d.members.get(i) ?? []) out.add(id);
  });
  return [...out];
}

// ---- combinations ----

/** The compound formed by `left` then `right`, if listed. */
export const joined = (d: Dict, left: number, right: number) => d.pairIndex.get(left * d.size + right);

/** The compound word of an index, with its linking elements. */
export const comboWord = (d: Dict, idx: number) => d.combos[idx].word;

/** The linking element of gap `i` as written ("s", "-e", ""). */
export const linkOf = (d: Dict, idx: number, gap: number) => LINKS[d.combos[idx].links[gap]];

/** For each left word, the right words it forms a two-part compound with. */
export function rightsOf(d: Dict): Map<number, number[]> {
  const m = new Map<number, number[]>();
  for (const k of d.pairIndex.keys()) {
    const l = Math.floor(k / d.size);
    m.set(l, [...(m.get(l) ?? []), k % d.size]);
  }
  return m;
}
