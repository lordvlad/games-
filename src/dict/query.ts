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

/** A word's tags including every ancestor in the tag tree. */
export function tagClosure(d: Dict, id: number): Set<number> {
  const s = new Set<number>();
  for (const t of d.tagsOf.get(id) ?? []) for (let at = t; at >= 0; at = d.tags[at].parent) s.add(at);
  return s;
}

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

/** Two tags are close when they share a parent, far when they do not. */
export const closeTags = (d: Dict, a: number, b: number) => a !== b && d.tags[a].parent >= 0 && d.tags[a].parent === d.tags[b].parent;

/**
 * Positions (in `ids`) of the shown words that ANY tag singles out. A tag singles out the one word that has it when only one does, and the one word
 * that lacks it when only one does. An odd-one-out question is unambiguous exactly when this is the one intended word, so a word
 * with several tags is welcome in the dictionary: "tomato" (fruit and vegetable) simply never makes a question where either reading
 * would give another answer. This replaces hand-kept lists of ambiguous words.
 */
export function singledOut(d: Dict, ids: number[]): Set<number> {
  const sets = ids.map(id => tagClosure(d, id));
  const count = new Map<number, number>();
  for (const s of sets) for (const t of s) count.set(t, (count.get(t) ?? 0) + 1);
  const out = new Set<number>();
  for (const [t, c] of count) {
    if (c === 1) out.add(sets.findIndex(s => s.has(t)));
    if (c === ids.length - 1) out.add(sets.findIndex(s => !s.has(t)));
  }
  return out;
}

/** `oddIndex` is the position of the intended odd word in `ids`. */
export const unambiguous = (d: Dict, ids: number[], oddIndex: number) => {
  const s = singledOut(d, ids);
  return s.size === 1 && s.has(oddIndex);
};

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

// ---- odd one out ----

export interface OddOpts {
  /** Items shown; one of them is the odd one. */
  n: number;
  /** The odd one comes from a sibling tag (same parent) or from another group. */
  rel: "close" | "far";
  /** Only tags that are (not) abstract. */
  abstract?: boolean;
  /** Tier window for the tags and for the words. */
  tier?: [number, number];
}
export interface OddQuestion {
  items: number[];
  /** Index into `items`. */
  odd: number;
  major: number;
  minor: number;
}

type Rng = () => number;
const draw = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

/**
 * Three-of-a-kind plus one: n-1 words under one tag, one word under another. All items share a part of speech (a German noun between
 * adjectives would give itself away by its capital), and the set must pass `unambiguous`, so no other tag can single out another
 * item. Null when the dictionary cannot satisfy the options.
 */
export function oddQuestion(d: Dict, o: OddOpts, rng: Rng = Math.random): OddQuestion | null {
  const [lo, hi] = o.tier ?? [1, 4];
  const okWord = (id: number) => d.tier[id] >= lo && d.tier[id] <= hi;
  const leaves = d.tags.map((_, i) => i).filter(t => (d.members.get(t)?.length ?? 0) > 0 && d.tags[t].tier <= hi && (o.abstract === undefined || d.tags[t].abstract === o.abstract));
  for (let attempt = 0; attempt < 60; attempt++) {
    const major = draw(leaves, rng);
    const minors = leaves.filter(t => (o.rel === "close" ? closeTags(d, major, t) : d.tags[t].parent !== d.tags[major].parent));
    if (!minors.length) continue;
    const minor = draw(minors, rng);
    const pos = d.pos[draw(d.members.get(major)!, rng)];
    const pool = (t: number) => (d.members.get(t) ?? []).filter(id => d.pos[id] === pos && okWord(id));
    const majors = pool(major).filter(id => tagClosure(d, id).has(major));
    const intruders = pool(minor).filter(id => !tagClosure(d, id).has(major));
    if (majors.length < o.n - 1 || !intruders.length) continue;
    const picked: number[] = [];
    for (const id of [...majors].sort(() => rng() - 0.5)) if (picked.length < o.n - 1 && !picked.some(p => d.text[p] === d.text[id])) picked.push(id);
    const odd = draw(intruders, rng);
    if (picked.length < o.n - 1 || picked.includes(odd)) continue;
    const at = Math.floor(rng() * o.n);
    const items = [...picked.slice(0, at), odd, ...picked.slice(at)];
    if (unambiguous(d, items, at)) return { items, odd: at, major, minor };
  }
  return null;
}
